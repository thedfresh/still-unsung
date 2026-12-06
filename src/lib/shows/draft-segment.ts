import type { DraftDoc, DraftSegment } from "./draft";

/** The draft's row with this key, in any set. */
export const segmentOf = (doc: DraftDoc, segmentKey: string): DraftSegment | undefined => doc.sets.flatMap((set) => set.segments).find((s) => s.key === segmentKey);

/** The draft with the row of this key changed by `change`; every other row stays as it is. */
export function withSegment(doc: DraftDoc, segmentKey: string, change: (segment: DraftSegment) => DraftSegment): DraftDoc {
  return { ...doc, sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map((segment) => (segment.key === segmentKey ? change(segment) : segment)) })) };
}
