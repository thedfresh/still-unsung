import { MODEL, modelInfo } from "@/lib/content-access";
import { derivedOf } from "@/lib/data/changes/derived";
import type { Tx } from "@/lib/data/changes/rows";
import { storedMarkOf } from "@/lib/data/visibility";
import { asRow, num, typeOf, type StoredItem } from "./events";

/**
 * What the stored changes say about records that no longer exist (HSA-652): what a record was when
 * it was deleted, which show it was on, and which show the rows of a lost show now point to.
 */

const SHOWS = modelInfo("Show").table;
/** The tables of the records that have a shared ID: an `entity` ref can be any of them. */
export const ENTITY_TABLES = Object.entries(MODEL.models).filter(([, info]) => info.entityKind !== null).map(([, info]) => info.table);
/** The parts of a show that say which show they are on. */
const SHOW_PARTS = ["Show", "Set", "Segment", "Recording", "BillEntry", "LineupEntry"];

/** The numbers of a list, each once, with no nulls. */
export const unique = (values: Iterable<number | null>): number[] => [...new Set([...values].filter((value): value is number => value !== null))];

/**
 * The stored delete items of records that no longer exist, newest first: what each record was
 * when it was deleted. A record is judged by its last applied delete.
 */
export async function deleteItemsOf(db: Tx, recordIds: readonly number[], tables: readonly string[]) {
  if (recordIds.length === 0 || tables.length === 0) return [];
  return db.changesetItem.findMany({
    where: { action: "DELETE", recordId: { in: [...recordIds] }, tableName: { in: [...tables] }, changeset: { status: "APPLIED" } },
    orderBy: [{ changeset: { appliedAt: "desc" } }, { changesetId: "desc" }],
    select: { tableName: true, recordId: true, before: true },
  });
}

/**
 * Of these records that no longer exist, those that were public when they were deleted: the mark
 * in the last applied delete item of the record, in one of `tables`. A record with no such item
 * is not in the set.
 */
export async function publicWhenDeleted(db: Tx, recordIds: readonly number[], tables: readonly string[]): Promise<Set<number>> {
  const judged = new Set<number>();
  const open = new Set<number>();
  for (const item of await deleteItemsOf(db, recordIds, tables)) {
    if (judged.has(item.recordId)) continue;
    judged.add(item.recordId);
    if (storedMarkOf(asRow(item.before))) open.add(item.recordId);
  }
  return open;
}

/**
 * The show of each record that no longer exists, from its stored delete item: a show is its own
 * show; a set, a recording or an entry names its show; a segment names its set. The fill-in needs
 * it for a citation or a note on a record that a later change merged away or deleted.
 */
export async function showsOfLostRecords(db: Tx, recordIds: readonly number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const setOf = new Map<number, number>();
  for (const item of await deleteItemsOf(db, recordIds, SHOW_PARTS.map((type) => modelInfo(type).table))) {
    if (out.has(item.recordId) || setOf.has(item.recordId)) continue;
    const row = asRow(item.before);
    const show = typeOf(item as StoredItem) === "Show" ? item.recordId : num(row, "showId");
    const set = num(row, "setId");
    if (show !== null) out.set(item.recordId, show);
    else if (set !== null) setOf.set(item.recordId, set);
  }
  const setIds = unique(setOf.values());
  const sets = new Map<number, number>();
  if (setIds.length > 0) {
    for (const set of await db.set.findMany({ where: { id: { in: setIds } }, select: { id: true, showId: true } })) sets.set(set.id, set.showId);
    for (const item of await deleteItemsOf(db, setIds.filter((id) => !sets.has(id)), [modelInfo("Set").table])) {
      const show = num(asRow(item.before), "showId");
      if (!sets.has(item.recordId) && show !== null) sets.set(item.recordId, show);
    }
  }
  for (const [record, set] of setOf) {
    const show = sets.get(set);
    if (show !== undefined) out.set(record, show);
  }
  return out;
}

/**
 * The show to link for a show the archive may have lost: the show itself, the show a merge moved
 * it into, the show the same change moved its parts to, or null when it was deleted.
 */
async function liveShowOf(db: Tx, showId: number, depth = 0): Promise<number | null> {
  if (await db.show.findUnique({ where: { id: showId }, select: { id: true } })) return showId;
  if (depth > 10) return null;
  const deletes = await db.changesetItem.findMany({
    where: { tableName: SHOWS, recordId: showId, action: "DELETE", changeset: { status: "APPLIED" } },
    orderBy: [{ changeset: { appliedAt: "desc" } }, { changesetId: "desc" }],
    select: { changesetId: true, detail: true },
  });
  const deleted = deletes[0];
  if (!deleted) return null;
  // A merge undone and done again has two applied deletes, and only the first names the show that is left.
  const merged = deletes.map((item) => derivedOf(item.detail)?.mergedInto).find((id) => id !== undefined);
  if (merged !== undefined) return liveShowOf(db, merged, depth + 1);
  const parts = ["Set", "Recording", "BillEntry", "LineupEntry"].map((type) => modelInfo(type).table);
  const moved = await db.changesetItem.findMany({ where: { changesetId: deleted.changesetId, action: "UPDATE", tableName: { in: parts } }, select: { before: true, after: true } });
  for (const item of moved) {
    const to = num(asRow(item.after), "showId");
    if (num(asRow(item.before), "showId") === showId && to !== null && to !== showId) return liveShowOf(db, to, depth + 1);
  }
  return null;
}

/**
 * Point the rows of the `touched` shows at a show that exists: after a merge, the show that is
 * left; after a delete, none. A row is checked again when its first show or its show now is
 * touched, so the undo of a merge, which moves the parts back, points the rows back too.
 */
export async function repointShows(db: Tx, touched: readonly number[]): Promise<void> {
  if (touched.length === 0) return;
  const rows = await db.recentUpdate.findMany({
    where: { firstShowId: { not: null }, OR: [{ firstShowId: { in: [...touched] } }, { showId: { in: [...touched] } }] },
    select: { firstShowId: true },
    distinct: ["firstShowId"],
  });
  for (const { firstShowId } of rows) {
    await db.recentUpdate.updateMany({ where: { firstShowId }, data: { showId: await liveShowOf(db, firstShowId as number) } });
  }
}

/**
 * Point every row with a show at a show that exists. The fill-in ends with it, so a run that
 * stopped before this step is finished by the next run.
 */
export async function repointEveryRow(db: Tx): Promise<void> {
  const rows = await db.recentUpdate.findMany({ where: { firstShowId: { not: null } }, select: { firstShowId: true }, distinct: ["firstShowId"] });
  await repointShows(db, unique(rows.map((row) => row.firstShowId)));
}
