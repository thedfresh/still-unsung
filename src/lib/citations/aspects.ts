/**
 * Which kind of record a citation aspect may cite (item 42 a). Pure, with no imports: save rule 24
 * reads it under plain Node too, for the legacy import's report.
 *
 * Only the aspects listed here are held to a kind. The older aspects are not yet: stored data
 * cites them on related records too (a bill row's billing, a credit's work credit).
 */
export const ASPECT_KINDS: Readonly<Record<string, readonly string[]>> = {
  SHOW_HUNTER_PERFORMED: ["SHOW"],
  SET_TYPE: ["SET"],
  SET_BAND: ["SET"],
  SET_INCOMPLETE_REASON: ["SET"],
  SEGMENT_JOIN: ["SEGMENT"],
  SEGMENT_VOCALS: ["SEGMENT", "VOCAL_ENTRY"],
  SEGMENT_DELIVERED_BY: ["SEGMENT"],
};

/** The words of an entity kind in a message: "SEGMENT" → "segment". */
const kindWords = (kind: string) => kind.toLowerCase().replaceAll("_", " ");

/**
 * Why a citation with this aspect cannot cite a record of this entity kind, or null when it may.
 * No aspect (the whole record) and an aspect with no listed kind fit any record.
 */
export function aspectRefusal(aspect: string | null, kind: string): string | null {
  const kinds = aspect ? ASPECT_KINDS[aspect] : undefined;
  if (!kinds || kinds.includes(kind)) return null;
  return `the aspect ${aspect} cites a ${kinds.map(kindWords).join(" or ")}, not a ${kindWords(kind)}.`;
}
