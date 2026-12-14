import type { Change, Edit } from "@/lib/changes/draft-change";
import { same } from "@/lib/same-value";

/** How a row of a list differs from the saved list (HSA-528): it is new, it moved, or a field changed. */
export type RowChange = "new" | "moved" | "changed";

/**
 * The fields a row's comparison leaves out: a stored position or sort key is the order, and the
 * order is "moved". `moved` is the show draft's own mark of a row the user moved.
 */
const ORDER_FIELDS = new Set(["position", "sortKey", "moved"]);

const withoutOrder = (row: object) => Object.fromEntries(Object.entries(row).filter(([field]) => !ORDER_FIELDS.has(field)));

type Row = { key: string; removed?: boolean; moved?: boolean };

const kept = <T extends Row>(rows: readonly T[]) => rows.filter((row) => row.removed !== true);

/**
 * The rows that moved between the saved list and the draft's list (HSA-528): the fewest rows that,
 * taken out and put back, turn the saved order into the draft's order. The other rows only
 * shifted, so one ↑ or one drag moves one row. A removed row and a new row are in neither order.
 *
 * When two answers are equally short (a swap of two neighbours), the rows in `prefer` and the rows
 * the draft marks `moved` are the moved ones. Without either, the row that now stands first moved
 * (the one ↑ was used on). Pure.
 */
export function movedRows<T extends Row>(saved: readonly T[], draft: readonly T[], prefer: ReadonlySet<string> = new Set()): Set<string> {
  const savedAt = new Map(kept(saved).map((row, index) => [row.key, index]));
  const rows = kept(draft).filter((row) => savedAt.has(row.key));
  const preferred = (row: T) => prefer.has(row.key) || row.moved === true;
  // The longest run of rows still in their saved order: the rows that stay. Among runs of the same
  // length, the run that keeps the fewest preferred rows.
  const best = rows.map(() => ({ length: 1, cost: 0, before: -1 }));
  rows.forEach((row, i) => {
    best[i].cost = preferred(row) ? 1 : 0;
    for (let j = 0; j < i; j += 1) {
      if (savedAt.get(rows[j].key)! > savedAt.get(row.key)!) continue;
      const length = best[j].length + 1;
      const cost = best[j].cost + (preferred(row) ? 1 : 0);
      // `<=`: of two equal runs, the one through the later row stays, so the row that now stands first moved.
      if (length > best[i].length || (length === best[i].length && cost <= best[i].cost)) best[i] = { length, cost, before: j };
    }
  });
  let end = -1;
  best.forEach((run, i) => {
    if (end < 0 || run.length > best[end].length || (run.length === best[end].length && run.cost <= best[end].cost)) end = i;
  });
  const stays = new Set<string>();
  for (let at = end; at >= 0; at = best[at].before) stays.add(rows[at].key);
  return new Set(rows.filter((row) => !stays.has(row.key)).map((row) => row.key));
}

/**
 * The rows of a draft's list that differ from the saved list, by key (HSA-528). A removed row is
 * not in either list. A row with no saved twin is new. A row whose fields differ, its position
 * left out, is changed. A row in `movedRows` is moved: one move marks one row, not the rows it
 * shifted. Changed wins over moved. Pure.
 */
export function rowChanges<T extends Row>(saved: readonly T[], draft: readonly T[], prefer?: ReadonlySet<string>): Map<string, RowChange> {
  const savedByKey = new Map(kept(saved).map((row) => [row.key, row]));
  const moved = movedRows(saved, draft, prefer);
  const out = new Map<string, RowChange>();
  for (const row of kept(draft)) {
    const old = savedByKey.get(row.key);
    if (!old) out.set(row.key, "new");
    else if (!same(withoutOrder(old), withoutOrder(row))) out.set(row.key, "changed");
    else if (moved.has(row.key)) out.set(row.key, "moved");
  }
  return out;
}

/**
 * The same for a list of plain values with no key (a text list): a row is keyed by its index. A
 * row past the saved list's end is new; a row with another value is changed.
 */
export function valueChanges<V>(saved: readonly V[], draft: readonly V[], keyOf: (index: number) => string): Map<string, RowChange> {
  const out = new Map<string, RowChange>();
  draft.forEach((value, index) => {
    if (index >= saved.length) out.set(keyOf(index), "new");
    else if (!same(saved[index], value)) out.set(keyOf(index), "changed");
  });
  return out;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isKeyedList = (value: unknown): value is Row[] => Array.isArray(value) && value.length > 0 && value.every((row) => isObject(row) && typeof row.key === "string");

/** A moved row of a draft, with its saved twin. */
interface MovedRow {
  saved: Record<string, unknown>;
  now: Record<string, unknown>;
}

/**
 * Every row the user moved in a whole draft (HSA-528): `movedRows` for each list of keyed rows, at
 * any depth (a place's names, a show's sets and each set's segments, a version's places). A row
 * that went to another list (a segment into another set) is new there, not moved. Pure.
 */
export function movedInDraft(saved: unknown, draft: unknown): Map<string, MovedRow> {
  const out = new Map<string, MovedRow>();
  const walk = (was: unknown, now: unknown) => {
    if (isKeyedList(now) && Array.isArray(was)) {
      const before = was.filter((row): row is Row => isObject(row) && typeof row.key === "string");
      const byKey = new Map(before.map((row) => [row.key, row]));
      for (const key of movedRows(before, now)) out.set(key, { saved: byKey.get(key) as Record<string, unknown>, now: now.find((row) => row.key === key) as Record<string, unknown> });
      for (const row of now) walk(byKey.get(row.key), row);
    } else if (isObject(was) && isObject(now)) {
      for (const field of Object.keys(now)) if (field in was) walk(was[field], now[field]);
    }
  };
  walk(saved, draft);
  return out;
}

/** True when an edit only writes a row's place in its list: an update of its position or sort key. */
export const orderOnlyEdit = (edit: Edit) => edit.op === "update" && Object.keys(edit.fields ?? {}).length > 0 && Object.keys(edit.fields ?? {}).every((field) => ORDER_FIELDS.has(field));

const orderOnly = (change: Change) => change.edits.length > 0 && change.edits.every(orderOnlyEdit);

/** True when a row's own fields are the same, its order and its lists (notes, citations: their own edits) left out. */
const sameOwnFields = ({ saved, now }: MovedRow) => {
  const own = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(withoutOrder(row)).filter(([, value]) => !Array.isArray(value)));
  return same(own(saved), own(now));
};

/**
 * The changes of a show or lyric draft as the user made them (HSA-528): what the save bar counts and
 * what the rows mark. A save renumbers the rows around a move, but a change that only writes a
 * row's place counts only for a row the user moved (`moved`, by change key: `movedInDraft`). That
 * row's mark is "changed", and `onlyMoved` names it, so the row can say "moved". A change that
 * `follows` from the others (the proposed labels) does not count. Every other change counts once,
 * with its own mark. The save still writes every change. Pure.
 */
export function countedChanges(changes: readonly Change[], moved: Iterable<string>): { count: number; marks: Map<string, Change["kind"]>; onlyMoved: Set<string> } {
  const marks = new Map<string, Change["kind"]>();
  for (const change of changes) if (!orderOnly(change) && !change.follows) marks.set(change.key, change.kind);
  const onlyMoved = new Set<string>();
  for (const key of moved) {
    if (marks.has(key)) continue;
    marks.set(key, "changed");
    onlyMoved.add(key);
  }
  return { count: marks.size, marks, onlyMoved };
}

/**
 * The same count for the edits of a record editor's save (HSA-528): every edit, but the edits that
 * only write a row's place, plus one for each row the user moved whose own fields did not change
 * (a row that changed has its own edit). Pure.
 */
export function countedEdits(edits: readonly Edit[], saved: unknown, draft: unknown): number {
  const moved = [...movedInDraft(saved, draft).values()].filter(sameOwnFields);
  return edits.filter((edit) => !orderOnlyEdit(edit)).length + moved.length;
}
