import { newKey, type DraftBillEntry, type DraftDoc, type DraftNote, type DraftSegment, type DraftSet } from "./draft";
import type { Placement, SegmentDraft } from "./edit-edits";

/**
 * What the editor does to the draft: each function takes the working copy and returns a new one.
 * Pure functions: no database, no React.
 */

type Keyed = { key: string };

/** Swap an item with its neighbour, skipping the items `skip` names (removed rows). */
export function moveItem<T extends Keyed>(list: T[], key: string, direction: -1 | 1, skip: (item: T) => boolean = () => false): T[] {
  const from = list.findIndex((item) => item.key === key);
  let to = from + direction;
  while (to >= 0 && to < list.length && skip(list[to])) to += direction;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export const canMove = <T extends Keyed>(list: T[], key: string, direction: -1 | 1, skip: (item: T) => boolean = () => false): boolean =>
  moveItem(list, key, direction, skip) !== list;

const replace = <T extends Keyed>(list: T[], key: string, patch: Partial<T>): T[] => list.map((item) => (item.key === key ? { ...item, ...patch } : item));

// --- Bill ---

export function addBill(doc: DraftDoc, act: NonNullable<DraftBillEntry["act"]>, actName: string, role: string, certainty: string): DraftDoc {
  const { key, seq } = newKey(doc, "bill");
  const entry: DraftBillEntry = { key, id: null, rev: 0, position: 0, role, certainty, act, actName, actHref: null, removed: false };
  return { ...doc, seq, bill: [...doc.bill, entry] };
}

export const patchBill = (doc: DraftDoc, key: string, patch: Partial<DraftBillEntry>): DraftDoc => ({ ...doc, bill: replace(doc.bill, key, patch) });

/** A new entry is dropped. A stored entry stays, marked removed, until the draft saves. */
export function removeBill(doc: DraftDoc, key: string, removed = true): DraftDoc {
  const entry = doc.bill.find((e) => e.key === key);
  if (!entry) return doc;
  return entry.id === null ? { ...doc, bill: doc.bill.filter((e) => e.key !== key) } : patchBill(doc, key, { removed });
}

export const moveBill = (doc: DraftDoc, key: string, direction: -1 | 1): DraftDoc => ({ ...doc, bill: moveItem(doc.bill, key, direction, (e) => e.removed) });

// --- Sets ---

export function addSet(doc: DraftDoc, setTypeId: number): DraftDoc {
  const { key, seq } = newKey(doc, "set");
  const set: DraftSet = { key, id: null, rev: 0, position: 0, setTypeId, band: null, incompleteReasonId: null, segments: [] };
  return { ...doc, seq, sets: [...doc.sets, set] };
}

export const patchSet = (doc: DraftDoc, key: string, patch: Partial<DraftSet>): DraftDoc => ({ ...doc, sets: replace(doc.sets, key, patch) });

export const moveSet = (doc: DraftDoc, key: string, direction: -1 | 1): DraftDoc => ({ ...doc, sets: moveItem(doc.sets, key, direction, (set) => !!set.removed) });

// --- Segments ---

const withSegments = (doc: DraftDoc, setKey: string, change: (segments: DraftSegment[]) => DraftSegment[]): DraftDoc => ({
  ...doc,
  sets: doc.sets.map((set) => (set.key === setKey ? { ...set, segments: change(set.segments) } : set)),
});

/** The rows of a set that are not deleted. A set is a flat list (item 148). */
export const liveRows = (segments: DraftSegment[]) => segments.filter((s) => !s.removed);

export function addSegment(doc: DraftDoc, setKey: string, where: Placement, values: SegmentDraft, workLabel: string | null, extra: Partial<DraftSegment> = {}): DraftDoc {
  const { key, seq } = newKey(doc, "seg");
  const next = withSegments({ ...doc, seq }, setKey, (segments) => {
    const target = where.kind === "end" ? undefined : segments.findIndex((s) => s.key === where.key);
    const at = target === undefined || target < 0 ? segments.length : where.kind === "before" ? target : target + 1;
    const segment: DraftSegment = { key, id: null, rev: 0, sortKey: "", values, workLabel, ...extra };
    return [...segments.slice(0, at), segment, ...segments.slice(at)];
  });
  return next;
}

export const patchSegment = (doc: DraftDoc, setKey: string, key: string, patch: Partial<DraftSegment>): DraftDoc =>
  withSegments(doc, setKey, (segments) => replace(segments, key, patch));

/** Move a segment one place up or down past the next live row of its set. */
export function moveSegment(doc: DraftDoc, setKey: string, key: string, direction: -1 | 1): DraftDoc {
  return withSegments(doc, setKey, (segments) => {
    const rows = liveRows(segments);
    const other = rows[rows.findIndex((s) => s.key === key) + direction];
    const me = segments.find((s) => s.key === key);
    if (!me || !other) return segments;
    const rest = segments.filter((s) => s.key !== key);
    const otherAt = rest.findIndex((s) => s.key === other.key);
    const at = direction === -1 ? otherAt : otherAt + 1;
    return [...rest.slice(0, at), { ...me, moved: true }, ...rest.slice(at)];
  });
}

/** Whether a segment is first or last in its set, for the buttons. */
export function segmentSpots(segments: DraftSegment[], key: string): { first: boolean; last: boolean } {
  const rows = liveRows(segments);
  return { first: rows[0]?.key === key, last: rows.at(-1)?.key === key };
}

// --- Notes ---

export function addNote(doc: DraftDoc, body: string, isPublic: boolean): DraftDoc {
  const { key, seq } = newKey(doc, "note");
  const note: DraftNote = { key, noteId: null, noteRev: 0, attachmentId: null, body, isPublic, alsoAttachedTo: 0, removed: false };
  return { ...doc, seq, notes: [...doc.notes, note] };
}

export const patchNote = (doc: DraftDoc, key: string, patch: Partial<DraftNote>): DraftDoc => ({ ...doc, notes: replace(doc.notes, key, patch) });

export function removeNote(doc: DraftDoc, key: string, removed = true): DraftDoc {
  const note = doc.notes.find((n) => n.key === key);
  if (!note) return doc;
  return note.noteId === null ? { ...doc, notes: doc.notes.filter((n) => n.key !== key) } : patchNote(doc, key, { removed });
}
