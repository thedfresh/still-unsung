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
    lines.push({ ...changeLine({ id: item.changesetId, ...item.changeset }), action: ACTION_WORDS[item.action] ?? "changed" });
    out.set(item.recordId, lines);
  }
  return out;
}
