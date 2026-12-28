import type { Tx } from "@/lib/data/changes/rows";
import { visibleEntityWhere, visibleWhere } from "@/lib/data/visibility";
import { ENTITY_TABLES, publicWhenDeleted, unique } from "./history";

/**
 * The read side of the stored rows (HSA-655): which rows a public reader may see now. A row is left
 * out when its show, or a record that its line names, is private now (HSA-652 keeps their
 * numbers). A record that no longer exists is judged as the save judged it: by the mark in its
 * last delete item; with no such item, the row stays out. A row whose show was deleted, with no
 * show left to link, stays out too.
 *
 * Known and accepted: a note made private after the change still counts in "Show notes". A note
 * has no shared ID, so its row cannot name it. Only the number shows, never the note.
 */

/** What the check reads of a stored row. */
export interface StoredRowRefs {
  firstShowId: number | null;
  showId: number | null;
  namedIds: readonly number[];
}

/** The records among `ids` that are public now, or were public when they were deleted. Three queries at most. */
async function publicRecords(db: Tx, ids: readonly number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const where = { id: { in: [...ids] } };
  const existing = await db.entity.findMany({ where, select: { id: true } });
  const open = await db.entity.findMany({ where: { AND: [where, visibleEntityWhere()] }, select: { id: true } });
  const found = new Set(existing.map((row) => row.id));
  const missing = ids.filter((id) => !found.has(id));
  const lost = missing.length > 0 ? await publicWhenDeleted(db, missing, ENTITY_TABLES) : new Set<number>();
  return new Set([...open.map((row) => row.id), ...lost]);
}

/**
 * The rows that a public reader may see now, in the order given. A fixed number of queries, whatever the number of rows.
 */
export async function rowsPublicNow<R extends StoredRowRefs>(db: Tx, rows: readonly R[]): Promise<R[]> {
  const showIds = unique(rows.map((row) => row.showId));
  const shows = showIds.length > 0 ? await db.show.findMany({ where: { AND: [{ id: { in: showIds } }, visibleWhere("show")] }, select: { id: true } }) : [];
  const publicShows = new Set(shows.map((show) => show.id));
  const named = await publicRecords(db, unique(rows.flatMap((row) => row.namedIds)));
  return rows.filter((row) => {
    // A fact about a show needs a public show to link now; a fact about no show (a song credit) has none.
    const showOk = row.firstShowId === null ? row.showId === null : row.showId !== null && publicShows.has(row.showId);
    return showOk && row.namedIds.every((id) => named.has(id));
  });
}
