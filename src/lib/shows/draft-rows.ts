import { newKey, type DraftDoc, type DraftSegment } from "./draft";
import { addSegment, patchSegment } from "./draft-ops";
import { BLANK_SEGMENT, textOrNull, type Placement } from "./edit-edits";
import { rowState } from "./setlist-row";

/**
 * What the setlist rows do to the draft: type a title, pick a work, choose New work, Talk or
 * Unknown song, add or remove a row. Each function takes the working copy and returns a new one.
 * Pure functions: no database, no React.
 */

/** A work of the catalogue, as the title field's suggestions give it. */
export interface PickedWork {
  id: number;
  label: string;
  defaultDelivery: string | null;
}

/** A segment of the draft by its set and its key. */
export const findSegment = (doc: DraftDoc, setKey: string, key: string): DraftSegment | undefined =>
  doc.sets.find((set) => set.key === setKey)?.segments.find((segment) => segment.key === key);

/** A new, blank row at a place in the set. The caller gets its key from `newKey(doc, "seg")`. */
export const addBlankRow = (doc: DraftDoc, setKey: string, where: Placement): DraftDoc => addSegment(doc, setKey, where, BLANK_SEGMENT, null, { typed: "" });

/** The user typed in the title field. The row loses its work, talk or unknown-song choice. */
export function typeTitle(doc: DraftDoc, setKey: string, key: string, text: string): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  if (!segment) return doc;
  const spoken = segment.values.delivery === "SPOKEN";
  return patchSegment(doc, setKey, key, {
    typed: text,
    newWork: false,
    workLabel: null,
    workDefaultDelivery: null,
    values: { ...segment.values, workId: null, delivery: spoken ? "" : segment.values.delivery },
  });
}

/** Pick a work of the catalogue. `segue` also marks that the row runs into the next. */
export function pickWork(doc: DraftDoc, setKey: string, key: string, work: PickedWork, segue = false): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  if (!segment) return doc;
  return patchSegment(doc, setKey, key, {
    typed: undefined,
    newWork: false,
    workLabel: work.label,
    workDefaultDelivery: work.defaultDelivery,
    values: { ...segment.values, workId: work.id, joinsNext: segue || segment.values.joinsNext },
  });
}

/** The typed text, or the title given ("+ New work" of the work picker, HSA-513), becomes the title of a work that the save makes. */
export function chooseNewWork(doc: DraftDoc, setKey: string, key: string, typed?: string): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  const title = (typed ?? segment?.typed)?.trim().replace(/\s+/g, " ") ?? "";
  if (!segment || title === "") return doc;
  return patchSegment(doc, setKey, key, { typed: undefined, newWork: true, workLabel: title, workDefaultDelivery: null, values: { ...segment.values, workId: null } });
}

/** The typed text is kept as the summary (when the summary is empty), so nothing typed is lost. */
const keepText = (segment: DraftSegment) => (textOrNull(segment.values.summary) === null ? (textOrNull(segment.typed ?? "") ?? "") : segment.values.summary);

/** Talk: a spoken segment with no work. */
export function chooseTalk(doc: DraftDoc, setKey: string, key: string): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  if (!segment) return doc;
  return patchSegment(doc, setKey, key, {
    typed: undefined,
    newWork: false,
    workLabel: null,
    workDefaultDelivery: null,
    values: { ...segment.values, workId: null, delivery: "SPOKEN", summary: keepText(segment) },
  });
}

/** Unknown song: a song with no work. It is the unknown-song choice, not a fake work. */
export function chooseUnknownSong(doc: DraftDoc, setKey: string, key: string): DraftDoc {
  const segment = findSegment(doc, setKey, key);
  if (!segment) return doc;
  return patchSegment(doc, setKey, key, {
    typed: undefined,
    newWork: false,
    workLabel: null,
    workDefaultDelivery: null,
    values: { ...segment.values, workId: null, delivery: segment.values.delivery === "SPOKEN" ? "" : segment.values.delivery, summary: keepText(segment) },
  });
}

export const toggleSegue = (doc: DraftDoc, setKey: string, key: string): DraftDoc => {
  const segment = findSegment(doc, setKey, key);
  return segment ? patchSegment(doc, setKey, key, { values: { ...segment.values, joinsNext: !segment.values.joinsNext } }) : doc;
};

/** Mark that a row runs into the next one. */
export const setSegue = (doc: DraftDoc, setKey: string, key: string, on: boolean): DraftDoc => {
  const segment = findSegment(doc, setKey, key);
  return segment && segment.values.joinsNext !== on ? patchSegment(doc, setKey, key, { values: { ...segment.values, joinsNext: on } }) : doc;
};

/** Pick a work only while the row still holds the text the search was for. A late answer is ignored. */
export function pickIfTyped(doc: DraftDoc, setKey: string, key: string, text: string, work: PickedWork, segue = false): DraftDoc {
  return findSegment(doc, setKey, key)?.typed === text ? pickWork(doc, setKey, key, work, segue) : doc;
}

/**
 * Go to the next row of the set. When the next row is blank, it takes the focus. When the next row
 * is filled, or the row is the last of its set, a new blank row goes right after this row.
 */
export function advance(doc: DraftDoc, setKey: string, key: string): { doc: DraftDoc; focusKey: string | null } {
  const segments = doc.sets.find((s) => s.key === setKey)?.segments ?? [];
  const at = segments.findIndex((s) => s.key === key);
  if (at < 0) return { doc, focusKey: null };
  const next = segments[at + 1];
  if (next && rowState(next) === "blank") return { doc, focusKey: next.key };
  return { doc: addBlankRow(doc, setKey, { kind: "after", key }), focusKey: newKey(doc, "seg").key };
}

/** A new blank row right above a row. */
export function insertAbove(doc: DraftDoc, setKey: string, key: string): { doc: DraftDoc; focusKey: string } {
  return { doc: addBlankRow(doc, setKey, { kind: "before", key }), focusKey: newKey(doc, "seg").key };
}

/** The row before a row in the set, or null for the first row. */
export function rowBefore(doc: DraftDoc, setKey: string, key: string): string | null {
  const segments = doc.sets.find((s) => s.key === setKey)?.segments ?? [];
  const at = segments.findIndex((s) => s.key === key);
  return at > 0 ? segments[at - 1].key : null;
}

/** Take out a blank new row. A row with a title or a stored row stays. */
export function removeBlankRow(doc: DraftDoc, setKey: string, key: string): DraftDoc {
  const set = doc.sets.find((s) => s.key === setKey);
  const segment = set?.segments.find((s) => s.key === key);
  if (!set || !segment || rowState(segment) !== "blank") return doc;
  return { ...doc, sets: doc.sets.map((s) => (s.key === setKey ? { ...s, segments: s.segments.filter((x) => x.key !== key) } : s)) };
}
