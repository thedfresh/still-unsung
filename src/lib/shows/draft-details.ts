import type { DraftDoc, DraftSegment } from "./draft";
import { patchSegment } from "./draft-ops";
import { findSegment } from "./draft-rows";
import { BLANK_SEGMENT, isSpoken, type SegmentDraft } from "./edit-edits";
import type { EditChoice } from "./edit-types";

/**
 * What the opened row of a setlist (HSA-229) does to the draft. Every change goes into the
 * working copy; the review counts the net differences from the stored show. Pure functions: no
 * database, no React.
 */

const segmentOf = findSegment;

/** Change some fields of a segment, read from the draft as it is now. */
export function patchValues(doc: DraftDoc, setKey: string, key: string, patch: Partial<SegmentDraft>): DraftDoc {
  const segment = segmentOf(doc, setKey, key);
  return segment ? patchSegment(doc, setKey, key, { values: { ...segment.values, ...patch } }) : doc;
}

/**
 * Pick or clear the work of a segment. A work picked or cleared settles the title. Talk that
 * picks a work stays spoken: it recites the work. A cleared spoken work is talk again.
 */
export function setWork(doc: DraftDoc, setKey: string, key: string, work: EditChoice | null): DraftDoc {
  const segment = segmentOf(doc, setKey, key);
  if (!segment) return doc;
  const values = { ...segment.values, workId: work?.id ?? null };
  return patchSegment(doc, setKey, key, { values, workLabel: work?.label ?? null, typed: undefined, newWork: false, workDefaultDelivery: null });
}

/** Set the delivery. A spoken delivery settles a typed title: with no work, the row is talk. */
export function setDelivery(doc: DraftDoc, setKey: string, key: string, delivery: string): DraftDoc {
  const segment = segmentOf(doc, setKey, key);
  if (!segment) return doc;
  const settles = isSpoken(delivery) && segment.typed !== undefined;
  return patchSegment(doc, setKey, key, { values: { ...segment.values, delivery }, ...(settles ? { typed: undefined, newWork: false } : {}) });
}

/**
 * Who spoke or delivered it. Robert Hunter is the default, stored as no person: picking him
 * clears the field, so the row names a speaker only when it is someone else.
 */
export function setSpeaker(doc: DraftDoc, setKey: string, key: string, person: EditChoice | null, hunterId: number | null): DraftDoc {
  return patchValues(doc, setKey, key, { deliveredBy: person && person.id !== hunterId ? person : null });
}

/**
 * A draft kept before the opened row held every segment field. Each segment without them takes
 * the stored segment's values, or a blank segment's for a new row, so no field reads as changed.
 */
export function fillSegmentValues(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  const storedValues = new Map(stored.sets.flatMap((set) => set.segments.map((segment) => [segment.key, segment.values] as const)));
  const fill = (segment: DraftSegment): DraftSegment => {
    // An old draft's values have only some of the fields today's type promises.
    const kept: Partial<SegmentDraft> = segment.values;
    if (kept.playedCertainty !== undefined) return segment;
    return { ...segment, values: { ...(storedValues.get(segment.key) ?? BLANK_SEGMENT), ...kept } };
  };
  return { ...doc, sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map(fill) })) };
}
