import type { PrismaClient } from "@/generated/prisma/client";
import { addedNames } from "@/lib/compound/merge-names";
import { addressOf } from "@/lib/data/addresses/paths";
import { saveAndApply, type SaveResult } from "@/lib/data/changes/admin-save";
import { derivedOf } from "@/lib/data/changes/derived";
import { readRow, type Tx } from "@/lib/data/changes/rows";
import type { AppliedItem } from "@/lib/data/changes/write-edits";
import type { RawEdit } from "@/lib/data/compound/delete";
import { repointDetailRows } from "@/lib/data/compound/detail-rows";
import { mergeEdits } from "@/lib/data/compound/merge";
import { deletesFromEditor, recordDeleteName } from "@/lib/data/compound/record-uses";
import { DRAFT_OF, editorChangeRoot } from "@/lib/data/records/delete-record";
import { moveCounts } from "@/lib/data/wording/record-merge";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { recordDraftKey } from "@/lib/validation/drafts";

/**
 * Merge a work, person, band, place or source into another of its kind, from its editor (HSA-403).
 * The review reads `recordMergePlan`: the shared merge (`mergeEdits`) and the detail rows the save
 * moves (`repointDetailRows`) run in a transaction that is rolled back, so the review lists exactly
 * what the save will move, and refuses in the save's words. The save is one `delete` with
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
  /** The names that become other names of the record that stays. */
  names: string[];
  /** The addresses of the record that goes, each now a redirect to the record that stays. */
  addresses: MergeAddress[];
  /** The save's refusal in words; null when the merge can go ahead. */
  refusal: string | null;
}

/** The signal that ends the trial run: its transaction is rolled back. */
class TrialDone extends Error {}

/** The merge's edits and the detail rows it moves, from a trial that is rolled back; or the save's refusal. */
async function trialMerge(db: PrismaClient, type: string, id: number, survivorId: number): Promise<{ edits: RawEdit[]; detail: AppliedItem[]; refusal: string | null }> {
  let edits: RawEdit[] = [];
  let detail: AppliedItem[] = [];
  try {
    await db.$transaction(async (t) => {
      const tx = t as unknown as Tx;
      edits = await mergeEdits(tx, { type, loserId: id, survivorId });
      detail = await repointDetailRows(tx, 0, type, id, survivorId);
      throw new TrialDone();
    }, { timeout: 30_000 }); // a record with many rows moves each one: allow 30 seconds, as the preview does
  } catch (err) {
    if (err instanceof AppError && (err.code === "invalid_input" || err.code === "not_found")) return { edits: [], detail: [], refusal: err.message };
    if (!(err instanceof TrialDone)) throw err;
  }
  return { edits, detail, refusal: null };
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
  const base = { type, id, rev: loser.rev as number, name, survivorId, survivorName, moves: [], twins: [], names: [], addresses: [] };
  const trial = await trialMerge(db, type, id, survivorId);
  if (trial.refusal !== null || !survivor || survivorName === null) return { ...base, refusal: trial.refusal ?? `The ${type.toLowerCase()} to keep does not exist.` };
  // The survivor's own update (its other names, or its place inside the loser) is not a move.
  const others = trial.edits.filter((edit) => !(edit.type === type && (edit.id === survivorId || edit.id === id)));
  const items = [...others.map((edit) => ({ op: edit.op as string, type: edit.type as string })), ...trial.detail];
  return {
    ...base,
    moves: moveCounts(items.filter((item) => item.op === "update")),
    twins: moveCounts(items.filter((item) => item.op === "delete")),
    names: addedNames(type, loser, survivor),
    addresses: await addressesOf(db, type, loser, survivor, survivorName),
    refusal: null,
  };
}

/** Merge the record into the one to keep, as one change. The editor's kept draft of the record that goes goes too. */
export async function mergeRecord(input: { type: string; id: number; rev: number; survivorId: number; evidence: unknown }, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  if (!deletesFromEditor(input.type)) throw new AppError("invalid_input", `A ${input.type} is not merged from a record editor.`);
  const draft = { kind: DRAFT_OF[input.type], key: recordDraftKey(input.id) };
  // The review already showed what moves, so apply it. A refusal is words for the review, not an error page.
  return saveAndApply(() => ({ edits: [{ op: "delete", type: input.type, id: input.id, rev: input.rev, mergeInto: input.survivorId }], evidence: input.evidence, draft }), getUser);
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
