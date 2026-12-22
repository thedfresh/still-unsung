import { Prisma } from "@/generated/prisma/client";
import { same } from "@/lib/same-value";
import type { Row } from "@/lib/changes/labels";
import { modelInfo, typeOfTable as modelOfTable, usesEntityPublicFlag } from "@/lib/content-access";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/lib/roles";
import type { FieldValue, ParsedEdit } from "@/lib/validation/content";
import { readRow, type Tx } from "@/lib/data/changes/rows";
import { derivedOf, restoreDerived, rewriteTexts } from "@/lib/data/changes/derived";
import { ConflictAbort, writeEdits, type AppliedItem } from "@/lib/data/changes/write-edits";
import { EVIDENCE_COLUMNS } from "@/lib/data/compound/detail-rows";

/**
 * Undo (data-model item 130). One function reverses a whole changeset from the `before` and
 * `after` states its items keep. The preview, the apply step, the Changes page and the MCP tool
 * all call it, so the rules live in one place.
 */

/** Thrown when the undo cannot run. The caller rolls the transaction back and shows the messages. */
export class UndoRefused extends Error {
  constructor(readonly messages: string[]) {
    super(messages.join(" "));
  }
}

/** The changeset a stored plan undoes, or null when the plan is a list of edits. */
export function undoTargetOf(plan: unknown): number | null {
  if (plan === null || typeof plan !== "object" || Array.isArray(plan)) return null;
  const target = (plan as { undo?: unknown }).undo;
  return typeof target === "number" && Number.isInteger(target) ? target : null;
}

type StoredItem = { position: number; tableName: string; recordId: number; label: string | null; before: unknown; after: unknown; detail: unknown };

interface Group {
  type: string;
  id: number;
  first: StoredItem;
  last: StoredItem;
}

/** Columns the undo never copies back: the database sets them. */
const SKIPPED = new Set(["id", "rev", "createdAt", "updatedAt"]);

const typeOfTable = (table: string): string => modelOfTable(table) ?? table;

/** A stored column value as an edit field. A JSON column set back to nothing needs the database null. */
function fieldValue(type: string, name: string, value: unknown): FieldValue {
  if (value === null && modelInfo(type).fields[name]?.type === "Json") return Prisma.DbNull as unknown as FieldValue;
  return value as FieldValue;
}

/** One record of the changeset: its first and last stored state, so a record changed twice reads once. */
function groupItems(items: StoredItem[]): Group[] {
  const groups = new Map<string, Group>();
  for (const item of items) {
    const key = `${item.tableName}:${item.recordId}`;
    const found = groups.get(key);
    if (found) found.last = item;
    else groups.set(key, { type: typeOfTable(item.tableName), id: item.recordId, first: item, last: item });
  }
  return [...groups.values()];
}

const nameOf = (group: Group) => group.first.label ?? `${group.type} ${group.id}`;


type Original = { id: number; appliedAt: Date | null };

/**
 * The later changes that still count as touching a record. A later change that was undone does
 * not count, and neither does the undo that reversed it: together they left the record as it was.
 */
async function laterChangesOf(tx: Tx, group: Group, original: Original): Promise<number[]> {
  const appliedAt = original.appliedAt ?? new Date(0);
  const items = await tx.changesetItem.findMany({
    where: {
      tableName: group.first.tableName,
      recordId: group.id,
      changeset: {
        id: { not: original.id },
        status: { in: ["APPLIED", "UNDONE"] },
        OR: [{ appliedAt: { gt: appliedAt } }, { appliedAt, id: { gt: original.id } }],
      },
    },
    orderBy: [{ changeset: { appliedAt: "asc" } }, { changesetId: "asc" }],
    select: { changesetId: true, changeset: { select: { status: true, undoesId: true } } },
  });
  const undoneIds = items.map((item) => item.changeset.undoesId).filter((id): id is number => id !== null);
  const undone = new Set((await tx.changeset.findMany({ where: { id: { in: undoneIds }, status: "UNDONE" }, select: { id: true } })).map((c) => c.id));
  const counted = items.filter((item) => item.changeset.status === "APPLIED" && !(item.changeset.undoesId !== null && undone.has(item.changeset.undoesId)));
  return [...new Set(counted.map((item) => item.changesetId))];
}

/** A changeset as the merge compares it: its evidence columns. */
const onlyEvidence = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([name]) => (EVIDENCE_COLUMNS as readonly string[]).includes(name)));

/**
 * The columns this change changed in a record, `now` being the record as stored. A created record
 * counts all its columns. A column the stored row does not have is not here, so a column added later
 * never blocks an undo. A source's slug is not here when the change left one and it is gone now: the
 * migration `clear_source_slugs` cleared it (item 208), so it does not block the undo, and the undo does not write it back.
 */
function changedColumns(group: Group, now: Row | null): string[] {
  const before = group.first.before as Row | null;
  const after = group.last.after as Row | null;
  const cleared = group.type === "Source" && now?.slug === null && typeof after?.slug === "string";
  const counts = (name: string) => !SKIPPED.has(name) && !(cleared && name === "slug");
  if (before === null || after === null) return Object.keys(after ?? before ?? {}).filter(counts);
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names].filter((name) => counts(name) && !same(before[name], after[name]));
}

/** True when each column holds, now, what the change left in it. A column the table no longer has is not compared. */
function leftAsFound(left: Row, now: Row, columns: string[]): boolean {
  return columns.every((name) => !(name in now) || same(left[name], now[name]));
}

/**
 * Compare each record now with the state this change left it in. Returns the records as they are
 * now, or the messages that name every record a later change touched.
 */
async function readCurrent(tx: Tx, groups: Group[], original: Original): Promise<{ current: Map<Group, Row | null>; messages: string[] }> {
  const current = new Map<Group, Row | null>();
  const messages: string[] = [];
  for (const group of groups) {
    const stored = group.last.after as Row | null;
    const read = await readRow(tx, group.type, group.id);
    // A changeset that a merge pointed at another record (its evidence) is compared by its evidence columns only,
    // in the merge and in the undo of it alike: the rest of it (its status, a later undo) is history the merge never owned.
    const evidence = group.type === "Changeset";
    const left = evidence && stored ? onlyEvidence(stored) : stored;
    const now = evidence && read ? onlyEvidence(read) : read;
    current.set(group, now);
    const later = await laterChangesOf(tx, group, original);
    if (later.length > 0) {
      messages.push(`${nameOf(group)} was changed after this change, by change ${later[0]}. Undo change ${later[0]} first, or fix it by hand.`);
    } else if (left === null ? now !== null : now === null || !leftAsFound(left, now, evidence ? Object.keys(left) : changedColumns(group, now))) {
      messages.push(`${nameOf(group)} changed after this change, but no change records it. Fix it by hand.`);
    }
  }
  return { current, messages };
}

/** The stored columns that the table no longer has. A shared record also keeps its public flag and page text. */
function missingColumns(edit: ParsedEdit): string[] {
  const known = modelInfo(edit.type).fields;
  const shared = usesEntityPublicFlag(edit.type) ? ["isPublic", "pageText"] : [];
  return Object.keys(edit.fields).filter((name) => !(name in known) && !shared.includes(name));
}

/** The edit that reverses one record, or null when the change created and then deleted it. `now` is the record as stored. */
function inverseOf(group: Group, now: Row | null): ParsedEdit | null {
  const before = group.first.before as Row | null;
  const after = group.last.after as Row | null;
  const { type, id } = group;
  const rev = typeof now?.rev === "number" ? now.rev : undefined;
  if (before === null && after === null) return null;
  // Created by the change: delete it.
  if (before === null) return { op: "delete", type, id, rev, fields: {} };
  // Deleted by the change: bring it back from `before`, with the same ID.
  if (after === null) {
    const fields: Record<string, FieldValue> = {};
    for (const [name, value] of Object.entries(before)) {
      if (name !== "id" && name !== "updatedAt") fields[name] = fieldValue(type, name, value);
    }
    // One step past the stored version, so nobody who read the old version can write over it.
    if (typeof before.rev === "number") fields.rev = before.rev + 1;
    return { op: "create", type, id, fields };
  }
  // Changed by the change: write back the columns it changed, and only those.
  const fields: Record<string, FieldValue> = {};
  for (const name of changedColumns(group, now)) fields[name] = fieldValue(type, name, before[name]);
  return { op: "update", type, id, rev, fields };
}

/**
 * A show's place name must be at its place before the show points at that place again (the undo of
 * a place merge): move the place-name updates in front of the first show update, in place.
 */
function placeNamesFirst(edits: ParsedEdit[]): void {
  const names = edits.filter((edit) => edit.type === "PlaceName" && edit.op === "update");
  const rest = edits.filter((edit) => !names.includes(edit));
  const at = rest.findIndex((edit) => edit.type === "Show" && edit.op === "update");
  if (names.length === 0 || at < 0) return;
  edits.splice(0, edits.length, ...rest.slice(0, at), ...names, ...rest.slice(at));
}

/** An edit message in the words of an undo: no edit number, and no advice for an edit call. */
function undoWords(message: string): string {
  return message.replace(/^Edit \d+: /, "").replace(/ Delete them or move them to another record first, in the same call\.$/, " Undo the later change first, or fix it by hand.");
}

/**
 * After a restore: re-point the old addresses of each restored record, and rebuild the backlinks
 * to it. The texts that were restored get their own backlinks again, now that every record is back.
 */
async function restoreLinks(tx: Tx, groups: Group[], written: AppliedItem[]): Promise<void> {
  const created = written.filter((item) => item.op === "create");
  const restored = new Set(created.map((item) => `${item.type}:${item.id}`));
  for (const group of groups) {
    if (group.last.after !== null || !restored.has(`${group.type}:${group.id}`)) continue;
    const derived = derivedOf(group.last.detail);
    if (derived) await restoreDerived(tx, group.id, derived);
  }
  const ids = (type: string) => created.filter((item) => item.type === type).map((item) => item.id);
  // A record's page text names records that may come back later in the same undo.
  const pageTexts = created.filter((item) => usesEntityPublicFlag(item.type)).map((item) => item.id);
  await rewriteTexts(tx, ids("Note"), ids("GuidePage"), pageTexts);
}

/**
 * Reverse a changeset inside the open transaction. Refuses (throws `UndoRefused`) when the
 * changeset is not applied, when a later change touched one of its records, or when a created
 * record now has attachments. Nothing is merged. Returns the written items; the caller saves
 * them as a new changeset and calls `markUndone`.
 */
export async function undoItems(tx: Tx, changesetId: number, actor: Actor): Promise<AppliedItem[]> {
  const original = await tx.changeset.findUnique({
    where: { id: changesetId },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!original) throw new AppError("not_found", `Change ${changesetId} does not exist.`);
  if (original.status === "UNDONE") throw new UndoRefused([`Change ${changesetId} was already undone.`]);
  if (original.status !== "APPLIED") throw new UndoRefused([`Change ${changesetId} was never applied, so there is nothing to undo.`]);
  // Only the admin undoes any change. Any other role undoes only a change made by an agent. The
  // changeset's own path says that: it is fixed when the change is made, so a later role change
  // of the author does not move the line.
  if (actor.role !== "ADMIN" && original.path !== "MCP") {
    throw new UndoRefused([`Change ${changesetId} was not made by an agent. Ask the user to undo it in the admin.`]);
  }
  const groups = groupItems(original.items);
  const { current, messages } = await readCurrent(tx, groups, original);
  if (messages.length > 0) throw new UndoRefused(messages);
  // Last changed first: a record that came back is there before the records that point at it.
  const edits = groups
    .sort((a, b) => b.first.position - a.first.position)
    .map((group) => inverseOf(group, current.get(group) ?? null))
    .filter((edit): edit is ParsedEdit => edit !== null);
  const gone = edits.flatMap((edit) => missingColumns(edit).map((name) => `${edit.type} ${edit.id} has a stored value for "${name}", a column the table no longer has. Fix it by hand.`));
  if (gone.length > 0) throw new UndoRefused(gone);
  placeNamesFirst(edits);
  try {
    // The state each updated record had before the change: a break in it is old, and does not refuse the undo.
    const stored = new Map<string, Row>();
    for (const group of groups) {
      const before = group.first.before as Row | null;
      if (before !== null && group.last.after !== null) stored.set(`${group.type}:${group.id}`, before);
    }
    const written = await writeEdits(tx, edits, { undo: true, stored });
    await restoreLinks(tx, groups, written);
    return written;
  } catch (err) {
    if (err instanceof AppError) throw new UndoRefused([undoWords(err.message)]);
    if (err instanceof ConflictAbort) throw new UndoRefused(err.conflicts.map((c) => `${c.type} ${c.id} changed while the undo ran. Try again.`));
    throw err;
  }
}

/**
 * After the undo changeset is saved: mark the one it undid as undone and link the two. When the
 * undone changeset was itself an undo, the changeset it had undone counts as applied again.
 */
export async function markUndone(tx: Tx, undoId: number, undoneId: number): Promise<void> {
  const undone = await tx.changeset.findUnique({ where: { id: undoneId }, select: { undoesId: true } });
  await tx.changeset.update({ where: { id: undoneId }, data: { status: "UNDONE", undoneAt: new Date() } });
  await tx.changeset.update({ where: { id: undoId }, data: { undoesId: undoneId } });
  if (undone?.undoesId != null) {
    await tx.changeset.updateMany({ where: { id: undone.undoesId, status: "UNDONE" }, data: { status: "APPLIED", undoneAt: null } });
  }
}
