import type { PrismaClient } from "@/generated/prisma/client";
import type { ChangeLine } from "@/lib/records/edit-types";

/**
 * The one reader of a record's past changes, for the panel of every record editor and for the
 * show editor's History tab (HSA-357): one line per change, newest first, a change once per record.
 */

const ACTION_WORDS: Record<string, string> = { CREATE: "created", UPDATE: "changed", DELETE: "deleted" };

/**
 * One saved change as one line: its number, the day it was applied (`1978-05-23`) and its
 * summary. The record panels and the show editor's History tab both read it.
 */
export function changeLine(changeset: { id: number; summary: string; appliedAt: Date | null }): Omit<ChangeLine, "action"> {
  return { changesetId: changeset.id, when: changeset.appliedAt?.toISOString().slice(0, 10) ?? "", summary: changeset.summary };
}

/** A changeset item of an applied change, as the panels read it. */
export interface ChangeItemRow {
  recordId: number;
  action: string;
  changesetId: number;
  changeset: { summary: string; appliedAt: Date | null };
}

/** The select that gives `ChangeItemRow`. */
export const CHANGE_ITEM_SELECT = { recordId: true, action: true, changesetId: true, changeset: { select: { summary: true, appliedAt: true } } } as const;

/** The newest `limit` changes of each record, by record ID. `items` come newest first. */
export function changeLinesOf(items: ChangeItemRow[], limit: number): Map<number, ChangeLine[]> {
  const out = new Map<number, ChangeLine[]>();
  for (const item of items) {
    const lines = out.get(item.recordId) ?? [];
    if (lines.length >= limit || lines.some((line) => line.changesetId === item.changesetId)) continue;
    lines.push(changeLineOf(item));
    out.set(item.recordId, lines);
  }
  return out;
}

/** One change line of an item: its date, summary and what it did to the record. */
export const changeLineOf = (item: ChangeItemRow): ChangeLine => ({
  ...changeLine({ id: item.changesetId, ...item.changeset }),
  action: ACTION_WORDS[item.action] ?? "changed",
});

/**
 * The items of the newest `limit` applied changes of each record, newest first, read in the
 * database: at most `limit` grouped reads (each takes the next older change of every record that
 * has one) and one read of the items. The number of queries does not depend on the number of
 * records or on how many changes they have. `ids` are entity IDs, so a record is found by ID alone.
 */
export async function recentChangeItems(db: PrismaClient, ids: number[], tables: string[], limit: number): Promise<ChangeItemRow[]> {
  const where = { tableName: { in: tables }, changeset: { status: "APPLIED" as const } };
  const pairs: Array<{ recordId: number; changesetId: number }> = [];
  let older = new Map<number, number | null>(ids.map((id) => [id, null]));
  for (let round = 0; round < limit && older.size > 0; round++) {
    const rows = await db.changesetItem.groupBy({
      by: ["recordId"],
      where: { ...where, OR: [...older].map(([recordId, before]) => ({ recordId, ...(before === null ? {} : { changesetId: { lt: before } }) })) },
      _max: { changesetId: true },
    });
    older = new Map(rows.map((row) => [row.recordId, row._max.changesetId as number]));
    for (const [recordId, changesetId] of older) pairs.push({ recordId, changesetId: changesetId as number });
  }
  if (pairs.length === 0) return [];
  return db.changesetItem.findMany({ where: { ...where, OR: pairs }, orderBy: [{ changesetId: "desc" }, { id: "asc" }], select: CHANGE_ITEM_SELECT });
}
