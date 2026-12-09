import type { PrismaClient } from "@/generated/prisma/client";
import { addedNames } from "@/lib/compound/merge-names";
import { addressOf } from "@/lib/data/addresses/paths";
import { saveAndApply, type SaveResult } from "@/lib/data/changes/admin-save";
import { derivedOf } from "@/lib/data/changes/derived";
import { SAVE_TRANSACTION_TIMEOUT_MS } from "@/lib/data/changes/limits";
import { readRow, type Tx } from "@/lib/data/changes/rows";
import { ConflictAbort, writeEdits, type AppliedItem } from "@/lib/data/changes/write-edits";
import { expandEdits } from "@/lib/data/compound/expand";
import { droppedRows, lineupJoin, selfLinkEnds } from "@/lib/data/compound/merge-twins";
import { deletesFromEditor, recordDeleteName } from "@/lib/data/compound/record-uses";
import { DRAFT_OF, editorChangeRoot } from "@/lib/data/records/delete-record";
import { CHANGED_WHILE_READING_WORDS, joinWords, moveCounts, selfLinkWord, UNIQUE_CLASH_WORDS } from "@/lib/data/wording/record-merge";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { parseEdits } from "@/lib/validation/content";
import { recordDraftKey } from "@/lib/validation/drafts";

/**
 * Merge a work, person, band, place or source into another of its kind, from its editor (HSA-403).
 * The review reads `recordMergePlan`: the save itself (the shared expansion of the delete, then
 * `writeEdits`) runs in a transaction that is rolled back, so the review lists exactly what the
 * save will move, and refuses in the save's words. A clash that only the database finds comes back
 * as a refusal too. The save is one `delete` with
 * `mergeInto`, which the shared save expands and checks again. One changeset, so one Undo puts
 * both records back. The MCP tools have no merge: it stays an admin action.
 */

/** One address of the record that goes, and where it sends readers after the merge. */
export interface MergeAddress {
  from: string;
  /** The kept record's path, or its name when it has no path. */
  to: string;
}

/** What the merge review shows. */
export interface RecordMergePlan {
  type: string;
  /** The record that goes. */
  id: number;
  /** The version the review read: the save refuses the merge when the record moved on. */
  rev: number;
  /** `work "Test Song"`. */
  name: string;
  /** The record that stays. */
  survivorId: number;
  /** `work "Test Song (2)"`; null when it does not exist. */
  survivorName: string | null;
  /** What moves to the record that stays, by kind and count: "3 rows", "1 citation". */
  moves: string[];
  /** What goes because the record that stays already has the same: "1 outside ID". */
  twins: string[];
  /** Lineup entries joined with the kept one, which gains their instruments: "1 lineup entry is joined with the kept one, which now also has vocals". */
  joins: string[];
  /** The names that become other names of the record that stays. */
  names: string[];
  /** The links that go because they would join the record that stays to itself: "the link between "A" and its part "P" goes". */
  links: string[];
  /** How many saved changes name the record that goes as their evidence: they now name the record that stays. */
  evidence: number;
  /** The addresses of the record that goes, each now a redirect to the record that stays. */
  addresses: MergeAddress[];
  /** The save's refusal in words; null when the merge can go ahead. */
  refusal: string | null;
}

/** What the trial of a merge found: what the save wrote, and the links that go because they would join a record to itself. */
interface Trial {
  items: AppliedItem[];
  links: string[];
}

/** The signal that ends the trial run: its transaction is rolled back. */
class TrialDone extends Error {
  constructor(readonly trial: Trial) {
    super("trial done");
  }
}

/** A refusal in plain words: no edit number, and a clash on a unique value in the merge's own words. */
function refusalWords(err: AppError): string {
  return err.code === "conflict" ? UNIQUE_CLASH_WORDS : err.message.replace(/^Edit \d+: /, "");
}

/** The links of the record that goes that would join the record that stays to itself, in words. */
async function selfLinkWords(tx: Tx, type: string, id: number, survivorId: number): Promise<string[]> {
  const words: string[] = [];
  const bare = async (record: unknown) => ((await recordDeleteName(tx, { type, id: record as number })) ?? "").replace(/^[a-z]+ "(.*)"$/, "$1");
  for (const row of (await droppedRows(tx, type, id, survivorId)).filter((dropped) => dropped.keep === null)) {
    const ends = selfLinkEnds(row.model, row.before);
    if (ends) words.push(selfLinkWord(row.model, await bare(ends[0]), await bare(ends[1])));
  }
  return words;
}

/**
 * The merge as the save would write it, in a transaction that is rolled back: the shared expansion
 * of the delete, then `writeEdits`. So every refusal of the save, a clash on a unique value too,
 * comes back as words and never as an error.
 */
async function trialMerge(db: PrismaClient, type: string, id: number, survivorId: number): Promise<{ trial: Trial; refusal: null } | { trial: null; refusal: string }> {
  try {
    await db.$transaction(async (t) => {
      const tx = t as unknown as Tx;
      const links = await selfLinkWords(tx, type, id, survivorId);
      const edits = parseEdits(await expandEdits(tx, [{ op: "delete", type, id, mergeInto: survivorId }], "ADMIN"), "ADMIN");
      throw new TrialDone({ items: await writeEdits(tx, edits), links });
    }, { timeout: SAVE_TRANSACTION_TIMEOUT_MS }); // a record with many rows moves each one
  } catch (err) {
    if (err instanceof TrialDone) return { trial: err.trial, refusal: null };
    if (err instanceof AppError && ["invalid_input", "not_found", "conflict"].includes(err.code)) return { trial: null, refusal: refusalWords(err) };
    if (err instanceof ConflictAbort) return { trial: null, refusal: CHANGED_WHILE_READING_WORDS };
    throw err;
  }
  return { trial: null, refusal: CHANGED_WHILE_READING_WORDS };
}

/** The addresses of the record that goes: its old paths and its own path, each sent to the record that stays. */
async function addressesOf(db: PrismaClient, type: string, loser: Record<string, unknown>, survivor: Record<string, unknown>, survivorName: string): Promise<MergeAddress[]> {
  const old = (await db.address.findMany({ where: { entityId: loser.id as number }, select: { path: true }, orderBy: { id: "asc" } })).map((row) => row.path);
  const own = addressOf(type, loser.slug as string | null);
  const to = addressOf(type, survivor.slug as string | null) ?? `the ${survivorName}`;
  return [...new Set([...(own ? [own] : []), ...old])].map((from) => ({ from, to }));
}

/** The review of a merge; null when the record that goes does not exist. */
export async function recordMergePlan(type: string, id: number, survivorId: number, db: PrismaClient = getPrisma()): Promise<RecordMergePlan | null> {
  if (!deletesFromEditor(type)) throw new AppError("invalid_input", `A ${type} is not merged from a record editor.`);
  const tx = db as unknown as Tx;
  const [loser, survivor, name, survivorName] = await Promise.all([readRow(tx, type, id), readRow(tx, type, survivorId), recordDeleteName(tx, { type, id }), recordDeleteName(tx, { type, id: survivorId })]);
  if (!loser || name === null) return null;
  const base = { type, id, rev: loser.rev as number, name, survivorId, survivorName, moves: [], twins: [], joins: [], names: [], links: [], evidence: 0, addresses: [] };
  const { trial, refusal } = await trialMerge(db, type, id, survivorId);
  if (trial === null || !survivor || survivorName === null) return { ...base, refusal: refusal ?? `The ${type.toLowerCase()} to keep does not exist.` };
  const dropped = await droppedRows(tx, type, id, survivorId);
  // A kept lineup entry that gains the instruments of its copy is told in its own line.
  const joined = new Map<string, string[]>();
  for (const row of dropped) {
    const join = await lineupJoin(tx, row);
    if (join) joined.set(`${row.model}:${row.id}`, [...join.instruments, ...(join.sings ? ["vocals"] : [])]);
  }
  const keeps = new Set(dropped.filter((row) => row.keep !== null).map((row) => `${row.model}:${row.keep}`));
  // The survivor's own update (its other names, or its place inside the loser) and a kept row that gains from its copy are not moves.
  const others = trial.items.filter((item) => !(item.type === type && (item.id === survivorId || item.id === id)) && !(item.op === "update" && keeps.has(`${item.type}:${item.id}`)));
  // A link that goes, and a copy that joins the kept row, are told in their own lines: not as plain copies.
  const goes = new Set([...dropped.filter((row) => row.keep === null).map((row) => `${row.model}:${row.id}`), ...joined.keys()]);
  const adds = [...new Set([...joined.values()].flat())];
  const moved = others.filter((item) => item.type !== "Changeset");
  return {
    ...base,
    moves: moveCounts(moved.filter((item) => item.op === "update")),
    twins: moveCounts(moved.filter((item) => item.op === "delete" && !goes.has(`${item.type}:${item.id}`))),
    joins: joined.size > 0 ? [joinWords(joined.size, adds)] : [],
    names: addedNames(type, loser, survivor),
    links: trial.links,
    evidence: others.filter((item) => item.type === "Changeset").length,
    addresses: await addressesOf(db, type, loser, survivor, survivorName),
    refusal: null,
  };
}

/** Merge the record into the one to keep, as one change. The editor's kept draft of the record that goes goes too. */
export async function mergeRecord(input: { type: string; id: number; rev: number; survivorId: number; evidence: unknown }, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  if (!deletesFromEditor(input.type)) throw new AppError("invalid_input", `A ${input.type} is not merged from a record editor.`);
  const draft = { kind: DRAFT_OF[input.type], key: recordDraftKey(input.id) };
  // The review already showed what moves, so apply it. A refusal is words for the review, not an error page.
  try {
    return await saveAndApply(() => ({ edits: [{ op: "delete", type: input.type, id: input.id, rev: input.rev, mergeInto: input.survivorId }], evidence: input.evidence, draft }), getUser);
  } catch (err) {
    // A clash the review did not find: say it in the merge's own words, with no edit number.
    if (err instanceof AppError && err.code === "conflict") return { status: "blocked", messages: [UNIQUE_CLASH_WORDS] };
    throw err;
  }
}

/** The line the kept record's editor shows after a merge: which record went, and whether an undo brought it back. */
export interface MergedRecordLine {
  changesetId: number;
  /** `work "Test Song"`, as it was. */
  name: string;
  undone: boolean;
}

/** The editor's line after a merge into this record, read from the change itself. Null when the change is not a merge of this type into it. */
export async function mergedRecordLine(type: string, survivorId: number, changesetId: number, db: PrismaClient = getPrisma()): Promise<MergedRecordLine | null> {
  const change = await editorChangeRoot(type, changesetId, (roots) => roots.find((item) => derivedOf(item.detail)?.mergedInto === survivorId), db);
  return change && { changesetId, name: change.name, undone: change.undone };
}
