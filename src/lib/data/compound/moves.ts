import { planBreak, planJoin } from "@/lib/compound/set-break";
import { orderBySet, planMove, stoppedSegues, type Destination, type SegmentRow } from "@/lib/compound/moves";
import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import { deleteEdits, type RawEdit } from "@/lib/data/compound/delete";

/** The segments of some sets, with the version number each edit needs. */
type StoredSegment = SegmentRow & { rev: number };

const asSegments = (rows: Array<{ id: number; rev: number; setId: number; sortKey: string; joinsNext: string }>): StoredSegment[] =>
  rows.map((row) => ({ id: row.id, rev: row.rev, setId: row.setId, sortKey: row.sortKey, joinsNext: row.joinsNext === "RUNS_INTO" ? "RUNS_INTO" : "STOPS" }));

const SEGMENT_COLUMNS = { id: true, rev: true, setId: true, sortKey: true, joinsNext: true } as const;

/** The sets of a show in reading order. */
async function showSets(tx: Tx, showId: number) {
  return tx.set.findMany({ where: { showId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, rev: true, showId: true, position: true, setTypeId: true } });
}

/** One update per segment that changes: its new place and a segue that now stops. */
function segmentEdits(rows: StoredSegment[], placed: ReadonlyMap<number, { setId: number | { ref: string }; sortKey?: string }>, stopped: readonly number[]): RawEdit[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ids = new Set([...placed.keys(), ...stopped]);
  return [...ids].map((id) => {
    const where = placed.get(id);
    const row = byId.get(id)!;
    const fields: Record<string, unknown> = {};
    if (where && where.setId !== row.setId) fields.setId = where.setId;
    if (where?.sortKey !== undefined && where.sortKey !== row.sortKey) fields.sortKey = where.sortKey;
    if (stopped.includes(id)) fields.joinsNext = "STOPS";
    return { op: "update", type: "Segment", id, rev: row.rev, fields };
  }).filter((edit) => Object.keys(edit.fields as object).length > 0);
}

/**
 * Move segments to a place in a set of the same show (architecture 3.1, `moveSegments`). The moved
 * segments keep their reading order and get sort keys between the neighbours at the new place; the
 * others keep theirs. A segue stays only between two segments that still follow each other.
 */
export async function moveSegmentEdits(tx: Tx, segmentIds: readonly number[], to: Destination): Promise<RawEdit[]> {
  if (segmentIds.length === 0) throw new AppError("invalid_input", "Name at least one segment to move.");
  const moving = await tx.segment.findMany({ where: { id: { in: [...segmentIds] } }, select: { ...SEGMENT_COLUMNS, set: { select: { showId: true } } } });
  const missing = segmentIds.find((id) => !moving.some((row) => row.id === id));
  if (missing !== undefined) throw new AppError("not_found", `Segment ${missing} does not exist.`);
  const target = await tx.set.findUnique({ where: { id: to.setId }, select: { showId: true } });
  if (!target) throw new AppError("not_found", `Set ${to.setId} does not exist.`);
  if (moving.some((row) => row.set.showId !== target.showId)) throw new AppError("invalid_input", "Segments move only inside one show.");
  const sets = await showSets(tx, target.showId);
  const rows = asSegments(await tx.segment.findMany({ where: { setId: { in: sets.map((set) => set.id) } }, select: SEGMENT_COLUMNS }));
  const touched = new Set([to.setId, ...moving.map((row) => row.setId)]);
  const grouped = orderBySet(rows.filter((row) => touched.has(row.setId)));
  // Show order of the sets, then the order inside each.
  const inShow = new Map(sets.filter((set) => touched.has(set.id)).map((set) => [set.id, grouped.get(set.id) ?? []]));
  try {
    const plan = planMove(inShow, segmentIds, to);
    const stopped = stoppedSegues([...inShow.values()].flat(), plan.order);
    return segmentEdits(rows, plan.placed, stopped);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("invalid_input", err instanceof Error ? err.message : "The move cannot be made.");
  }
}

/**
 * A setbreak before a segment (architecture 3.1, `splitSet`): a new set follows the set, and the
 * segment and every segment after it go into the new set, with the sort keys they have. The type of
 * the new set, and the numbers of the later sets, come from the same rule as the editor's setbreak.
 * Sets later in the show move one place down when the place is taken.
 */
export async function splitSetEdits(tx: Tx, setId: number, beforeSegmentId: number): Promise<RawEdit[]> {
  const set = await tx.set.findUnique({ where: { id: setId }, select: { id: true, showId: true, position: true } });
  if (!set) throw new AppError("not_found", `Set ${setId} does not exist.`);
  const rows = asSegments(await tx.segment.findMany({ where: { setId }, select: SEGMENT_COLUMNS }));
  const ordered = orderBySet(rows).get(setId) ?? [];
  const from = ordered.findIndex((row) => row.id === beforeSegmentId);
  if (from < 0) throw new AppError("invalid_input", `Segment ${beforeSegmentId} is not in set ${setId}.`);
  if (from === 0) throw new AppError("invalid_input", "A setbreak needs a segment before it in the set. The first segment cannot start a new set.");
  const sets = await showSets(tx, set.showId);
  const types = (await tx.setType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true, displayName: true } })).map((t) => ({ id: t.id, label: t.displayName || t.name }));
  const index = sets.findIndex((s) => s.id === setId);
  const plan = planBreak(types, sets.map((s) => s.setTypeId), index);
  const free = !sets.some((s) => s.position === set.position + 1);
  const edits: RawEdit[] = [];
  const ref = "split-set";
  // Make room for the new set, last set first, then make the set.
  for (const later of sets.filter((s) => !free && s.position > set.position)) edits.push({ op: "update", type: "Set", id: later.id, rev: later.rev, fields: { position: later.position + 1 } });
  for (const [at, typeId] of plan.retyped) {
    const retyped = sets[at];
    const moved = edits.find((e) => e.type === "Set" && e.id === retyped.id) as { fields: Record<string, unknown> } | undefined;
    if (moved) moved.fields.setTypeId = typeId;
    else edits.push({ op: "update", type: "Set", id: retyped.id, rev: retyped.rev, fields: { setTypeId: typeId } });
  }
  edits.push({ op: "create", type: "Set", ref, fields: { showId: set.showId, position: set.position + 1, setTypeId: plan.newTypeId } });
  const tail = ordered.slice(from);
  // A pseudo ID stands for the new set: the segues across the break stop.
  const after = new Map<number, number[]>([[setId, ordered.slice(0, from).map((r) => r.id)], [-1, tail.map((r) => r.id)]]);
  const stopped = stoppedSegues(rows, after);
  edits.push(...segmentEdits(rows, new Map(tail.map((row) => [row.id, { setId: { ref } }])), stopped));
  return edits;
}

/**
 * Join a set with the set above it (architecture 3.1, `joinSets`): the segments go to the end of
 * the set above, in order, and the set is deleted with what hangs from it (its own lineup rows).
 */
export async function joinSetsEdits(tx: Tx, setId: number): Promise<RawEdit[]> {
  const set = await tx.set.findUnique({ where: { id: setId }, select: { id: true, rev: true, showId: true } });
  if (!set) throw new AppError("not_found", `Set ${setId} does not exist.`);
  const sets = await showSets(tx, set.showId);
  const at = sets.findIndex((s) => s.id === setId);
  if (at <= 0) throw new AppError("invalid_input", "The first set has no set above it to join.");
  const above = sets[at - 1];
  const rows = asSegments(await tx.segment.findMany({ where: { setId: { in: [setId, above.id] } }, select: SEGMENT_COLUMNS }));
  const ordered = orderBySet(rows);
  const moving = ordered.get(setId) ?? [];
  const edits: RawEdit[] = [];
  // The setbreak goes: the later sets count down, and one main set left is the plain "Set" (rule 9).
  const types = (await tx.setType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true, displayName: true } })).map((t) => ({ id: t.id, label: t.displayName || t.name }));
  for (const [i, typeId] of planJoin(types, sets.map((s) => s.setTypeId), at).retyped) edits.push({ op: "update", type: "Set", id: sets[i].id, rev: sets[i].rev, fields: { setTypeId: typeId } });
  if (moving.length > 0) {
    const inShow = new Map([[above.id, ordered.get(above.id) ?? []], [setId, moving]]);
    const plan = planMove(inShow, moving.map((r) => r.id), { setId: above.id, at: "end" });
    edits.push(...segmentEdits(rows, plan.placed, stoppedSegues(rows, plan.order)));
  }
  edits.push(...(await deleteEdits(tx, [{ type: "Set", id: setId, rev: set.rev }], moving.map((r) => ({ type: "Segment", id: r.id })))));
  return edits;
}
