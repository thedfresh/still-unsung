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

/** The index after the last descendant of the segment at `index`. */
export function blockEnd(segments: DraftSegment[], index: number): number {
  const inside = new Set([segments[index].key]);
  let end = index + 1;
  while (end < segments.length && segments[end].parentKey !== null && inside.has(segments[end].parentKey!)) {
    inside.add(segments[end].key);
    end += 1;
  }
  return end;
}

const siblingsOf = (segments: DraftSegment[], parentKey: string | null) => segments.filter((s) => s.parentKey === parentKey && !s.removed);

export function addSegment(doc: DraftDoc, setKey: string, where: Placement, values: SegmentDraft, workLabel: string | null, extra: Partial<DraftSegment> = {}): DraftDoc {
  const { key, seq } = newKey(doc, "seg");
  const next = withSegments({ ...doc, seq }, setKey, (segments) => {
    const target = where.kind === "end" ? undefined : segments.findIndex((s) => s.key === where.key);
    const parentKey = where.kind === "end" || target === undefined || target < 0 ? null : where.kind === "inside" ? segments[target].key : segments[target].parentKey;
    const at = target === undefined || target < 0 ? segments.length : where.kind === "before" ? target : blockEnd(segments, target);
    const segment: DraftSegment = { key, id: null, rev: 0, parentKey, sortKey: "", values, workLabel, ...extra };
    return [...segments.slice(0, at), segment, ...segments.slice(at)];
  });
  return next;
}

export const patchSegment = (doc: DraftDoc, setKey: string, key: string, patch: Partial<DraftSegment>): DraftDoc =>
  withSegments(doc, setKey, (segments) => replace(segments, key, patch));

/** Take a segment with its children out of the list. Returns the block and what is left. */
function takeBlock(segments: DraftSegment[], key: string) {
  const at = segments.findIndex((s) => s.key === key);
  const end = blockEnd(segments, at);
  return { block: segments.slice(at, end), rest: [...segments.slice(0, at), ...segments.slice(end)] };
}

/** Move a segment one place up or down among its siblings. Its children go with it. */
export function moveSegment(doc: DraftDoc, setKey: string, key: string, direction: -1 | 1): DraftDoc {
  return withSegments(doc, setKey, (segments) => {
    const me = segments.find((s) => s.key === key);
    if (!me) return segments;
    const siblings = siblingsOf(segments, me.parentKey);
    const other = siblings[siblings.findIndex((s) => s.key === key) + direction];
    if (!other) return segments;
    const { block, rest } = takeBlock(segments, key);
    const otherAt = rest.findIndex((s) => s.key === other.key);
    const at = direction === -1 ? otherAt : blockEnd(rest, otherAt);
    return [...rest.slice(0, at), { ...block[0], moved: true }, ...block.slice(1), ...rest.slice(at)];
  });
}

/** Put a segment inside the sibling before it, as that sibling's last child. */
export function nestSegment(doc: DraftDoc, setKey: string, key: string): DraftDoc {
  return withSegments(doc, setKey, (segments) => {
    const me = segments.find((s) => s.key === key);
    if (!me) return segments;
    const siblings = siblingsOf(segments, me.parentKey);
    const before = siblings[siblings.findIndex((s) => s.key === key) - 1];
    if (!before) return segments;
    const { block, rest } = takeBlock(segments, key);
    const at = blockEnd(rest, rest.findIndex((s) => s.key === before.key));
    return [...rest.slice(0, at), { ...block[0], parentKey: before.key, moved: true }, ...block.slice(1), ...rest.slice(at)];
  });
}

/** Take a segment out of its container: it goes right after the container. */
export function unnestSegment(doc: DraftDoc, setKey: string, key: string): DraftDoc {
  return withSegments(doc, setKey, (segments) => {
    const me = segments.find((s) => s.key === key);
    const parent = me?.parentKey == null ? undefined : segments.find((s) => s.key === me.parentKey);
    if (!me || !parent) return segments;
    const { block, rest } = takeBlock(segments, key);
    const at = blockEnd(rest, rest.findIndex((s) => s.key === parent.key));
    return [...rest.slice(0, at), { ...block[0], parentKey: parent.parentKey, moved: true }, ...block.slice(1), ...rest.slice(at)];
  });
}

/** Whether a segment can move, nest or unnest, for the buttons. */
export function segmentSpots(segments: DraftSegment[], key: string): { first: boolean; last: boolean; nested: boolean } {
  const me = segments.find((s) => s.key === key);
  const siblings = siblingsOf(segments, me?.parentKey ?? null);
  return { first: siblings[0]?.key === key, last: siblings.at(-1)?.key === key, nested: me?.parentKey !== null && me?.parentKey !== undefined };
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
