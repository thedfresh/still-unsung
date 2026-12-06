import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import type { DraftDoc, DraftSegment, DraftSet } from "./draft";
import { patchSegment } from "./draft-ops";
import { clearPassages, rowWork } from "./draft-lyrics";
import { findSegment } from "./draft-rows";
import { BLANK_SEGMENT, isSpoken, type SegmentDraft } from "./edit-edits";
import type { EditChoice } from "./edit-types";

/**
 * What the opened row of a setlist (HSA-229) does to the draft. Every change goes into the
 * working copy; the review counts the net differences from the stored show. Pure functions: no
 * database, no React.
 */

/** Change some fields of a segment, read from the draft as it is now. */
export function patchValues(doc: DraftDoc, setKey: string, key: string, patch: Partial<SegmentDraft>): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  return segment ? patchSegment(doc, setKey, key, { values: { ...segment.values, ...patch } }) : doc;
}

/**
 * Pick or clear the work of a segment. A work picked or cleared settles the title. Talk that
 * picks a work stays spoken: it recites the work. A cleared spoken work is talk again.
 *
 * A changed work also resets "how sure of the work" to confirmed: it was said of the old work.
 * With no words from or tune from, the versions can only be of the old work, so they go (rule
 * 13), and the variant ticks of the words version go with it (rule 28).
 */
export function setWork(doc: DraftDoc, setKey: string, key: string, work: EditChoice | null): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  if (!segment) return doc;
  const settled = { workLabel: work?.label ?? null, typed: undefined, newWork: false, workDefaultDelivery: null };
  if (rowWork(segment) === (work ? `work:${work.id}` : null)) return patchSegment(doc, setKey, key, settled);
  const old = segment.values;
  const versionsGo = old.wordsFrom === null && old.tuneFrom === null;
  const values = { ...old, workId: work?.id ?? null, workCertainty: "CONFIRMED", ...(versionsGo ? { wordsVersion: null, tuneVersion: null } : {}) };
  // Passages covered, renditions of a passage and new passages belong to the old work (rule 13).
  const lyrics = segment.lyrics ? clearPassages(segment.lyrics, versionsGo) : segment.lyrics;
  return patchSegment(doc, setKey, key, { values, ...settled, ...(lyrics ? { lyrics } : {}) });
}

/** Set the delivery. A spoken delivery settles a typed title: with no work, the row is talk. */
export function setDelivery(doc: DraftDoc, setKey: string, key: string, delivery: string): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  if (!segment) return doc;
  const settles = isSpoken(delivery) && segment.typed !== undefined;
  return patchSegment(doc, setKey, key, { values: { ...segment.values, delivery }, ...(settles ? { typed: undefined, newWork: false } : {}) });
}

/**
 * Who spoke or delivered it, as picked. The import names Robert Hunter on stage talk (items 111,
 * 114), and no person also reads as Hunter, the default; the row names neither (`chipsOf`).
 */
export function setSpeaker(doc: DraftDoc, setKey: string, key: string, person: EditChoice | null): DraftDoc {
  return patchValues(doc, setKey, key, { deliveredBy: person });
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
    if (Object.keys(BLANK_SEGMENT).every((name) => name in kept)) return segment;
    return { ...segment, values: { ...(storedValues.get(segment.key) ?? BLANK_SEGMENT), ...kept } };
  };
  return { ...doc, sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map(fill) })) };
}

/**
 * A draft kept before a set held its page text and public mark (HSA-351). Each set without them
 * takes the stored set's values, or a new record's for a new set, so neither reads as changed.
 */
export function fillSetFields(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  const storedSets = new Map(stored.sets.map((set) => [set.key, set]));
  const fill = (set: DraftSet): DraftSet => {
    const kept: Partial<DraftSet> = set;
    if (kept.pageText !== undefined && kept.publicMark !== undefined) return set;
    const from = storedSets.get(set.key) ?? NEW_RECORD_PANEL_FIELDS;
    return { ...set, pageText: kept.pageText ?? from.pageText, publicMark: kept.publicMark ?? from.publicMark };
  };
  return { ...doc, sets: doc.sets.map(fill) };
}
