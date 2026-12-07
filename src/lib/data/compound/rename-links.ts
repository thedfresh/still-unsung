import type { Row } from "@/lib/changes/labels";
import { NAME_FIELD } from "@/lib/changes/rename-notes";
import { usesEntityPublicFlag } from "@/lib/content-access";
import { resolveWikilink, type BacklinkDb } from "@/lib/data/backlinks";
import { typeOfKind } from "@/lib/data/changes/describe";
import { rewriteTexts, syncBacklinks } from "@/lib/data/changes/derived";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { retargetWikilinks, wikilinksOf, type Wikilink } from "@/lib/data/text/rewrite";
import { kindOfPrefix } from "@/lib/wikilinks";

/**
 * A rename rewrites the wikilinks that name the old name (HSA-433). A wikilink names its target by
 * title or name, so without this step a rename leaves every link to the record dead.
 *
 * The step runs in the shared save, before the writes, and adds one update for each note, guide
 * page or page text that needs new words. The stored plan, the preview, the apply and the Undo
 * then hold name and links together: one Undo brings back both. It finds the texts from the
 * backlinks table (no scan of all text). It reads the type names from `PREFIX_KIND`, so an old
 * alias such as `musician:` or `album:` is covered.
 *
 * Four cases leave links as they are, and each one gives a note for the review:
 * - A link of the old name that resolves to another record (a shared name: the oldest record wins).
 * - A new name that another record holds and wins (the links would move to that record).
 * - A new name that cannot be written inside a link (a bracket, a bar, a hash or a line break).
 * - Two renames in one call that swap names: the whole call is refused.
 *
 * A note that the same call creates has no backlinks yet, so this step cannot find it. Its links
 * stay as written.
 */

type RawEdit = Record<string, unknown>;
const isObject = (value: unknown): value is RawEdit => value !== null && typeof value === "object" && !Array.isArray(value);
const keyOf = (type: unknown, id: unknown) => `${String(type)}:${String(id)}`;
const lower = (text: string) => text.trim().toLowerCase();
/** A name that would break a wikilink if written inside it. */
const UNWRITABLE = /[[\]|#\r\n]/;
const MAX_LISTED = 10;

/** One text that holds links: where it is stored and its words. */
interface TextHolder {
  type: string;
  id: number;
  field: "body" | "pageText";
  text: string;
  rev: number | undefined;
  /** How the review names it. */
  label: string;
}

export interface RenamedLinks {
  plan: unknown;
  /** Words for the review: what the save leaves as it is, and why. They do not block the apply. */
  notes: string[];
  /** Why the whole call cannot go on. Empty when it can. */
  refusals: string[];
}

/** One rename in a list of edits. */
interface Rename {
  edit: RawEdit;
  type: string;
  id: number;
  kind: (typeof NAME_FIELD)[string]["kind"];
  oldName: string;
  newName: string;
  /** The record the links resolve to: the place for a place name. */
  entityId: number;
  /** The stored row, for its position (a place name). */
  row: Row;
}

const revOf = (row: Row) => (typeof row.rev === "number" ? row.rev : undefined);

/** The text holders that link to a record, found from the backlinks, read in a few batches. A holder the call deletes is left out. */
async function holdersOf(tx: Tx, entityIds: number[], deleted: ReadonlySet<string>): Promise<TextHolder[]> {
  const rows = await tx.backlink.findMany({ where: { toEntityId: { in: entityIds } }, select: { fromNoteId: true, fromGuidePageId: true, fromEntityId: true } });
  const noteIds = [...new Set(rows.flatMap((r) => (r.fromNoteId === null ? [] : [r.fromNoteId])))];
  const pageIds = [...new Set(rows.flatMap((r) => (r.fromGuidePageId === null ? [] : [r.fromGuidePageId])))];
  const fromIds = [...new Set(rows.flatMap((r) => (r.fromEntityId === null ? [] : [r.fromEntityId])))];
  const holders: TextHolder[] = [];
  for (const note of await tx.note.findMany({ where: { id: { in: noteIds } }, select: { id: true, body: true, rev: true }, orderBy: { id: "asc" } })) {
    if (!deleted.has(keyOf("Note", note.id))) holders.push({ type: "Note", id: note.id, field: "body", text: note.body, rev: note.rev, label: `Note ${note.id}` });
  }
  for (const page of await tx.guidePage.findMany({ where: { id: { in: pageIds } }, select: { id: true, body: true, rev: true }, orderBy: { id: "asc" } })) {
    if (!deleted.has(keyOf("GuidePage", page.id))) holders.push({ type: "GuidePage", id: page.id, field: "body", text: page.body, rev: page.rev, label: `Guide page ${page.id}` });
  }
  // The page texts: one read of the entities, then one read of the rows of each type (for `rev`).
  const byType = new Map<string, Map<number, string>>();
  for (const entity of await tx.entity.findMany({ where: { id: { in: fromIds } }, select: { id: true, kind: true, pageText: true }, orderBy: { id: "asc" } })) {
    const type = typeOfKind(entity.kind);
    if (type === null || entity.pageText === null || deleted.has(keyOf(type, entity.id))) continue;
    byType.set(type, (byType.get(type) ?? new Map()).set(entity.id, entity.pageText));
  }
  for (const [type, texts] of byType) {
    const revs = new Map((await delegateOf(tx, type).findMany({ where: { id: { in: [...texts.keys()] } } })).map((row) => [row.id as number, revOf(row)]));
    for (const [id, text] of texts) holders.push({ type, id, field: "pageText", text, rev: revs.get(id), label: `${type} ${id} page text` });
  }
  return holders;
}

/** The renames of a list of edits: an update that changes the name of a Work, Source, Person, Band or PlaceName, past a change of case only. */
async function renamesOf(tx: Tx, input: unknown[]): Promise<Rename[]> {
  const renames: Rename[] = [];
  for (const edit of input) {
    if (!isObject(edit) || edit.op !== "update" || typeof edit.type !== "string" || typeof edit.id !== "number" || !Number.isInteger(edit.id) || !isObject(edit.fields)) continue;
    const named = Object.hasOwn(NAME_FIELD, edit.type) ? NAME_FIELD[edit.type] : null;
    const newName = named ? edit.fields[named.field] : undefined;
    if (!named || typeof newName !== "string") continue;
    const row = await delegateOf(tx, edit.type).findUnique({ where: { id: edit.id } });
    const oldName = row?.[named.field];
    // A change of case only still resolves: the lookup ignores case.
    if (!row || typeof oldName !== "string" || lower(oldName) === lower(newName)) continue;
    // A place name is one name of a place; its links resolve to the place.
    const entityId = edit.type === "PlaceName" ? (row.placeId as number) : edit.id;
    renames.push({ edit, type: edit.type, id: edit.id, kind: named.kind, oldName: oldName.trim(), newName: newName.trim(), entityId, row });
  }
  return renames;
}

/** The message for two renames that swap names, or null. */
function swapOf(renames: Rename[]): string | null {
  for (const [i, a] of renames.entries()) {
    for (const b of renames.slice(i + 1)) {
      if (a.kind === b.kind && lower(a.newName) === lower(b.oldName) && lower(b.newName) === lower(a.oldName)) {
        return `Two renames in this call swap names: ${a.type} ${a.id} "${a.oldName}" to "${a.newName}", and ${b.type} ${b.id} "${b.oldName}" to "${b.newName}". The links to each name would change hands. Rename one record to a temporary name first, in its own save.`;
      }
    }
  }
  return null;
}

/** True when the renamed record would win the new name over the record that holds it now (the oldest wins; for a place, the latest name row). */
async function wouldWin(tx: Tx, rename: Rename, winner: number): Promise<boolean> {
  if (rename.kind !== "place") return rename.entityId < winner;
  const theirs = await tx.placeName.findFirst({ where: { placeId: winner, name: { equals: rename.newName, mode: "insensitive" } }, orderBy: { position: "desc" }, select: { position: true } });
  return typeof rename.row.position === "number" && theirs !== null && rename.row.position > theirs.position;
}

/** Why a rename leaves its links as they are, in words for the review; null when it can rewrite them. */
async function blockOf(tx: Tx, rename: Rename): Promise<"unwritable" | "taken" | null> {
  if (UNWRITABLE.test(rename.newName)) return "unwritable";
  // One lookup for the whole rename: it gives the same answer for every link of the new name.
  const winner = await resolveWikilink(tx as unknown as BacklinkDb, { kind: rename.kind, target: rename.newName });
  if (winner === null || winner === rename.entityId) return null;
  return (await wouldWin(tx, rename, winner)) ? null : "taken";
}

/** The note for the review about the texts that keep the old name. */
function leftNote(rename: Rename, why: "unwritable" | "taken", left: TextHolder[]): string {
  const listed = left.slice(0, MAX_LISTED).map((h) => h.label);
  const more = left.length > MAX_LISTED ? ` and ${left.length - MAX_LISTED} more` : "";
  const reason =
    why === "taken"
      ? `Another ${rename.kind} already has the name "${rename.newName}", and links to that name go to it.`
      : `The name "${rename.newName}" cannot go inside a wikilink: it has a bracket, a bar, a hash or a line break.`;
  return `${reason} ${left.length === 1 ? "This text keeps" : "These texts keep"} the old name "${rename.oldName}" in ${left.length === 1 ? "its link" : "their links"}, and the links stay dead: ${listed.join(", ")}${more}.`;
}

/**
 * Add the text updates that a rename needs to a list of edits. An edit that is not a rename passes
 * through. A text the call already updates gets the new words in that edit, so a record has one
 * update only. The list comes back as it was when no link changes. A refusal means the call stops.
 */
export async function rewriteRenamedLinks(tx: Tx, input: unknown): Promise<RenamedLinks> {
  if (!Array.isArray(input)) return { plan: input, notes: [], refusals: [] };
  const renames = await renamesOf(tx, input);
  const swap = swapOf(renames);
  if (swap) return { plan: input, notes: [], refusals: [swap] };
  const edits: unknown[] = [...input];
  const deleted = new Set(input.filter((e) => isObject(e) && e.op === "delete").map((e) => keyOf((e as RawEdit).type, (e as RawEdit).id)));
  const at = new Map<string, number>();
  input.forEach((e, i) => {
    if (isObject(e) && e.op === "update") at.set(keyOf(e.type, e.id), i);
  });
  const notes: string[] = [];
  let changed = false;

  for (const rename of renames) {
    // A link of the old name that resolves to another record (a shared name) is not this record's link.
    if ((await resolveWikilink(tx as unknown as BacklinkDb, { kind: rename.kind, target: rename.oldName })) !== rename.entityId) continue;
    const block = await blockOf(tx, rename);
    const namesOld = (link: Wikilink) => link.prefix !== null && kindOfPrefix(link.prefix) === rename.kind && lower(link.target) === lower(rename.oldName);
    const left: TextHolder[] = [];
    for (const holder of await holdersOf(tx, [rename.entityId], deleted)) {
      const index = at.get(keyOf(holder.type, holder.id));
      const existing = index === undefined ? null : (edits[index] as RawEdit);
      const existingFields = existing && isObject(existing.fields) ? existing.fields : null;
      // A text the call also writes: rewrite those new words, not the stored ones.
      const current = existingFields && typeof existingFields[holder.field] === "string" ? (existingFields[holder.field] as string) : holder.text;
      if (block !== null) {
        if (wikilinksOf(current).some(namesOld)) left.push(holder);
        continue;
      }
      const next = retargetWikilinks(current, (link) => (namesOld(link) ? rename.newName : null));
      if (next === current) continue;
      changed = true;
      if (existing) {
        edits[index!] = { ...existing, fields: { ...(existingFields ?? {}), [holder.field]: next } };
      } else {
        at.set(keyOf(holder.type, holder.id), edits.length);
        edits.push({ op: "update", type: holder.type, id: holder.id, ...(holder.rev === undefined ? {} : { rev: holder.rev }), fields: { [holder.field]: next } });
      }
    }
    if (block !== null && left.length > 0) notes.push(leftNote(rename, block, left));
  }
  return { plan: changed ? edits : input, notes, refusals: [] };
}

/** The item fields this step reads. */
interface WrittenItem {
  op: string;
  type: string;
  id: number;
  before: Row | null;
  after: Row | null;
}

/** True when the item renames a record past a change of case only. */
function isRename(item: WrittenItem): boolean {
  const named = item.op === "update" && Object.hasOwn(NAME_FIELD, item.type) ? NAME_FIELD[item.type] : null;
  const before = named ? item.before?.[named.field] : undefined;
  const after = named ? item.after?.[named.field] : undefined;
  return typeof before === "string" && typeof after === "string" && lower(before) !== lower(after);
}

/** True when the call changes a name that wikilinks use. */
export const changesName = (items: readonly WrittenItem[]): boolean => items.some(isRename);

/**
 * After the writes of a call that renames a record or is an undo, scan the texts again, once. An
 * edit scans its text when it is written, and the name it links may change later in the call (an
 * undo puts the texts back before the name). A name also changes which record wins a shared name:
 * the texts that link the record that held the name, or that hold it now, get their rows again.
 */
export async function rescanAfterRename(tx: Tx, items: readonly WrittenItem[]): Promise<void> {
  for (const item of items) {
    const isText = item.type === "Note" || item.type === "GuidePage" || usesEntityPublicFlag(item.type);
    if (isText && item.op !== "delete" && item.after) await syncBacklinks(tx, item.type, item.after, true);
  }
  const entityIds = new Set<number>();
  for (const item of items.filter(isRename)) {
    const named = NAME_FIELD[item.type];
    const names = [item.before?.[named.field], item.after?.[named.field]].filter((n): n is string => typeof n === "string");
    const same = names.map((name) => ({ [named.field]: { equals: name.trim(), mode: "insensitive" } }));
    const rows = await delegateOf(tx, item.type).findMany({ where: { OR: same }, select: { id: true, ...(item.type === "PlaceName" ? { placeId: true } : {}) } });
    for (const row of rows) entityIds.add((item.type === "PlaceName" ? row.placeId : row.id) as number);
    entityIds.add((item.type === "PlaceName" ? item.after?.placeId : item.id) as number);
  }
  if (entityIds.size === 0) return;
  const links = await tx.backlink.findMany({ where: { toEntityId: { in: [...entityIds] } }, select: { fromNoteId: true, fromGuidePageId: true, fromEntityId: true } });
  const ids = (pick: (l: (typeof links)[number]) => number | null) => [...new Set(links.flatMap((l) => (pick(l) === null ? [] : [pick(l) as number])))];
  await rewriteTexts(
    tx,
    ids((l) => l.fromNoteId),
    ids((l) => l.fromGuidePageId),
    ids((l) => l.fromEntityId),
  );
}
