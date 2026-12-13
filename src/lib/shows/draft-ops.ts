import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { newKey, type DraftBillEntry, type DraftDoc, type DraftSegment, type DraftSet } from "./draft";
import type { Placement, SegmentDraft } from "./edit-edits";
import { moveItem as moveTo } from "@/lib/order/move-item";

/**
 * What the editor does to the draft: each function takes the working copy and returns a new one.
 * Pure functions: no database, no React.
 */

type Keyed = { key: string };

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

/**
 * Move one item among the items an editor shows (not `skip`), from one shown index to another: a
 * drag, Alt ↑ and Alt ↓, or Move up and Move down (HSA-512). A skipped item (a removed one) keeps
 * its place. Nothing moved gives back the list itself.
 */
export function moveShown<T>(list: T[], from: number, to: number, skip: (item: T) => boolean): T[] {
  const slots = list.flatMap((item, i) => (skip(item) ? [] : [i]));
  const shown = slots.map((i) => list[i]);
  const moved = moveTo(shown, from, to);
  if (moved === shown) return list;
  const out = [...list];
  slots.forEach((slot, k) => {
    out[slot] = moved[k];
  });
  return out;
}

/** Move an act of the bill from one shown index to another. */
export const moveBill = (doc: DraftDoc, from: number, to: number): DraftDoc => ({ ...doc, bill: moveShown(doc.bill, from, to, (e) => e.removed) });

// --- Sets ---

export function addSet(doc: DraftDoc, setTypeId: number): DraftDoc {
  const { key, seq } = newKey(doc, "set");
  const set: DraftSet = { key, id: null, rev: 0, position: 0, setTypeId, band: null, incompleteReasonId: null, ...NEW_RECORD_PANEL_FIELDS, segments: [], lineup: [] };
  return { ...doc, seq, sets: [...doc.sets, set] };
}

export const patchSet = (doc: DraftDoc, key: string, patch: Partial<DraftSet>): DraftDoc => ({ ...doc, sets: replace(doc.sets, key, patch) });

/** Move a set from one shown index to another; a removed set keeps its place. */
export const moveSet = (doc: DraftDoc, from: number, to: number): DraftDoc => ({ ...doc, sets: moveShown(doc.sets, from, to, (set) => !!set.removed) });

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

/** Whether a segment is first or last in its set, for the buttons. */
export function segmentSpots(segments: DraftSegment[], key: string): { first: boolean; last: boolean } {
  const rows = liveRows(segments);
  return { first: rows[0]?.key === key, last: rows.at(-1)?.key === key };
}
