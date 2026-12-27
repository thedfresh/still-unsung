import type { Tx } from "@/lib/data/changes/rows";
import { eventsOf, rollBack, rollBackInPlace, type SetlistState } from "./events";
import { repointEveryRow } from "./history";
import { ITEM_SELECT, LISTED_CHANGESET, loadContext, readState, rowsOf } from "./store";

/**
 * Fill in the rows of the changes stored before the updates table (HSA-652). It walks back from
 * the records as they are now through every applied and undone change, newest first, so each
 * change is read against the setlist as it was then. A change that already has rows is left as it
 * is, so a second run writes nothing new. The names in a line and the public check are read from
 * the records as they are now; a record a later change deleted is judged by its stored delete
 * item, and a citation or note on a show that a later change merged away follows the show left.
 */
export async function fillRecentUpdates(db: Tx): Promise<{ changes: number; rows: number }> {
  let state: SetlistState = await readState(db);
  const done = new Set((await db.recentUpdate.findMany({ select: { changesetId: true }, distinct: ["changesetId"] })).map((row) => row.changesetId));
  const listed = new Set((await db.changeset.findMany({ where: LISTED_CHANGESET, select: { id: true } })).map((row) => row.id));
  const history = await db.changeset.findMany({
    where: { status: { in: ["APPLIED", "UNDONE"] }, appliedAt: { not: null } },
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    select: { id: true, appliedAt: true },
  });
  let changes = 0;
  let rows = 0;
  for (const changeset of history) {
    const items = await db.changesetItem.findMany({ where: { changesetId: changeset.id }, select: ITEM_SELECT, orderBy: { position: "asc" } });
    if (!listed.has(changeset.id) || done.has(changeset.id)) {
      rollBackInPlace(state, items);
      continue;
    }
    const before = rollBack(state, items);
    const events = eventsOf(items, await loadContext(db, items, before, state));
    const made = await rowsOf(db, { id: changeset.id, appliedAt: changeset.appliedAt as Date }, events);
    if (made.length > 0) await db.recentUpdate.createMany({ data: made });
    changes += 1;
    rows += made.length;
    state = before;
  }
  // A show a later change merged or deleted: point its rows at the show that is left, or at none.
  // Every row, not only this run's: a run that stopped before this step is finished here.
  await repointEveryRow(db);
  return { changes, rows };
}
