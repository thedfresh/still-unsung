import { whichTimeWords } from "@/lib/data/wording/passages";
import { newPassageLabel, type LabelledRole } from "@/lib/lyrics/labels";
import { moveItem } from "@/lib/order/move-item";
import type { PanelFields } from "@/lib/records/edit-types";
import { newKey, type DraftDoc, type DraftSegment } from "./draft";
import { segmentOf, withSegment } from "./draft-segment";
import type { EditChoice, EditKnownFrom, EditSegment } from "./edit-types";

/**
 * What a row records of the words sung (HSA-372), in the opened row's Words & notes band: the
 * variants of its words version it ticks (`SegmentVariant`, rule 28), the passages it covered in
 * the order sung (`PortionEntry`, item 79), and its renditions, changes in this row only
 * (`Rendition`, rule 30). A passage the work does not have yet is made in the same save (a plain
 * passage, by its role and number). Every change goes into the show's draft; `lyricChanges`
 * (`draft-lyric-changes.ts`) turns them into the shared save's edits. Pure functions: no
 * database, no React.
 */

/** A passage of the row's work: a stored one (`p-<id>`), or a new one of this draft (`psg-new<n>`). */
export interface LyricPassage {
  ref: string;
  label: string;
}

/** A passage covered. Its page text and public mark are in the footer of its ⋯ panel. */
export interface DraftPortionEntry extends Partial<PanelFields> {
  /** `pe-<id>`, or `pe-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  /** The stored position; 0 for a new entry. The save numbers the entries (`uniquePositions`). */
  position: number;
  passage: LyricPassage;
  /** Item 190: sung, but the recording does not let you hear it. A draft kept before HSA-529 has none: heard. */
  notHeard?: boolean;
  /** HSA-534: the place of the words version the words-sung switch set it at, in this draft only. The save keeps only the order. */
  place?: number;
  /** A stored entry the curator removed: the passage was left out. It stays in the list until the draft saves. */
  removed: boolean;
}

/** A plain passage the save makes on first use: its label and role (rule 34 keeps labels distinct). */
export interface DraftNewPassage {
  /** `psg-new<n>`. */
  key: string;
  label: string;
  role: LabelledRole;
}

/** A variant the row ticks. */
export interface DraftTick {
  /** `tick-<id>`, or `tick-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  variant: EditChoice;
  /**
   * HSA-373: a variant declared on the lyric page in this draft, not yet saved: its `ref` there,
   * which is also the key of its change. `variant.id` is then 0.
   */
  variantRef?: string;
  removed: boolean;
}

/** A rendition: a change in this row only. Its page text and public mark are in the footer of its ⋯ panel. */
export interface DraftRendition extends Partial<PanelFields> {
  /** `rd-<id>`, or `rd-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  /** Needed (rule 30); a blank one is none. */
  description: string;
  passage: LyricPassage | null;
  /** Which time: the key of a passage covered, for a passage listed more than once. */
  entryKey: string | null;
  /** The entry this rendition named before a × cleared it; "Keep" gives it back (HSA-372). Not saved. */
  clearedEntryKey?: string | null;
  /** CHANGED, ADDED or LEFT_OUT; null when not set. */
  change: string | null;
  /** PRIVATE. The words as sung. */
  wording: string;
  firstKnownFrom: EditKnownFrom | null;
  origin: EditChoice | null;
  originCertainty: string;
  removed: boolean;
}

/** The lyric records of one row in the draft. */
export interface SegmentLyricsDraft {
  portion: DraftPortionEntry[];
  ticks: DraftTick[];
  renditions: DraftRendition[];
  newPassages: DraftNewPassage[];
}

export const NO_LYRICS: SegmentLyricsDraft = { portion: [], ticks: [], renditions: [], newPassages: [] };

/** The ref of a stored passage. */
export const storedPassage = (passage: EditChoice): LyricPassage => ({ ref: `p-${passage.id}`, label: passage.label });

/** The lyric records of a stored segment, as the draft starts them. */
export function lyricsOfSegment(segment: Pick<EditSegment, "portion" | "variantTicks" | "renditions">): SegmentLyricsDraft {
  const entryKey = (id: number | null) => (id === null || !segment.portion.some((entry) => entry.id === id) ? null : `pe-${id}`);
  return {
    portion: segment.portion.map((entry) => ({ key: `pe-${entry.id}`, id: entry.id, rev: entry.rev, position: entry.position, passage: storedPassage(entry.passage), notHeard: entry.notHeard, removed: false, pageText: entry.pageText, publicMark: entry.publicMark })),
    ticks: segment.variantTicks.map((tick) => ({ key: `tick-${tick.id}`, id: tick.id, rev: tick.rev, variant: tick.variant, removed: false })),
    renditions: segment.renditions.map((r) => ({
      key: `rd-${r.id}`,
      id: r.id,
      rev: r.rev,
      description: r.description,
      passage: r.passage ? storedPassage(r.passage) : null,
      entryKey: entryKey(r.portionEntryId),
      change: r.change,
      wording: r.wording,
      firstKnownFrom: r.firstKnownFrom,
      origin: r.origin,
      originCertainty: r.originCertainty,
      removed: false,
      pageText: r.pageText,
      publicMark: r.publicMark,
    })),
    newPassages: [],
  };
}

export const lyricsOf = (segment: DraftSegment): SegmentLyricsDraft => segment.lyrics ?? NO_LYRICS;
export const liveEntries = (segment: DraftSegment): DraftPortionEntry[] => lyricsOf(segment).portion.filter((entry) => !entry.removed);
export const liveTicks = (segment: DraftSegment): DraftTick[] => lyricsOf(segment).ticks.filter((tick) => !tick.removed);
export const liveRenditions = (segment: DraftSegment): DraftRendition[] => lyricsOf(segment).renditions.filter((r) => !r.removed);

/** Every lyric record of the draft, for the staleness check. */
export const allLyricRecords = (doc: DraftDoc): Array<{ key: string; rev: number }> =>
  doc.sets.flatMap((set) => set.segments.flatMap((segment) => {
    const lyrics = lyricsOf(segment);
    return [...lyrics.portion, ...lyrics.ticks, ...lyrics.renditions].filter((record) => record.id !== null);
  }));

const withLyrics = (doc: DraftDoc, segmentKey: string, change: (lyrics: SegmentLyricsDraft) => SegmentLyricsDraft): DraftDoc =>
  withSegment(doc, segmentKey, (segment) => ({ ...segment, lyrics: change(lyricsOf(segment)) }));

/** A new passage that no live entry and no live rendition names goes. */
export function dropUnusedPassages(lyrics: SegmentLyricsDraft): SegmentLyricsDraft {
  const named = new Set([...lyrics.portion.filter((e) => !e.removed).map((e) => e.passage.ref), ...lyrics.renditions.filter((r) => !r.removed).flatMap((r) => (r.passage ? [r.passage.ref] : []))]);
  const newPassages = lyrics.newPassages.filter((passage) => named.has(passage.key));
  return newPassages.length === lyrics.newPassages.length ? lyrics : { ...lyrics, newPassages };
}

// --- Variants used ---

/** True when the row ticks a variant, so its words version stays until the ticks come off (rule 28). */
export const wordsVersionLocked = (segment: DraftSegment): boolean => liveTicks(segment).length > 0;

/**
 * Tick or untick a variant of the words version. A stored tick taken off comes back instead of a
 * second one. `variantRef` names a variant declared in this draft and not yet saved (HSA-373).
 */
export function tickVariant(doc: DraftDoc, segmentKey: string, variant: EditChoice, on: boolean, variantRef?: string): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  if (!segment) return doc;
  const ticks = lyricsOf(segment).ticks;
  const found = ticks.find((tick) => (variantRef ? tick.variantRef === variantRef : !tick.variantRef && tick.variant.id === variant.id));
  if (on) {
    if (found && !found.removed) return doc;
    if (found) return withLyrics(doc, segmentKey, (l) => ({ ...l, ticks: l.ticks.map((t) => (t.key === found.key ? { ...t, removed: false } : t)) }));
    const { key, seq } = newKey(doc, "tick");
    const tick: DraftTick = { key, id: null, rev: 0, variant: variantRef ? { id: 0, label: variant.label } : variant, ...(variantRef ? { variantRef } : {}), removed: false };
    return withLyrics({ ...doc, seq }, segmentKey, (l) => ({ ...l, ticks: [...l.ticks, tick] }));
  }
  if (!found || found.removed) return doc;
  return withLyrics(doc, segmentKey, (l) => ({ ...l, ticks: l.ticks.flatMap((t) => (t.key !== found.key ? [t] : t.id === null ? [] : [{ ...t, removed: true }])) }));
}

// --- Passages covered ---

/** Add a passage of the work at the end of the passages covered: sung, or sung but not heard (item 190). */
export function addEntry(doc: DraftDoc, segmentKey: string, passage: LyricPassage, notHeard = false): DraftDoc {
  const { key, seq } = newKey(doc, "pe");
  return withLyrics({ ...doc, seq }, segmentKey, (l) => ({ ...l, portion: [...l.portion, { key, id: null, rev: 0, position: 0, passage, notHeard, removed: false }] }));
}

/** Mark a passage covered as not heard (item 190), or as heard again. */
export const setNotHeard = (doc: DraftDoc, segmentKey: string, entryKey: string, notHeard: boolean): DraftDoc =>
  withLyrics(doc, segmentKey, (l) => ({ ...l, portion: l.portion.map((e) => (e.key === entryKey ? { ...e, notHeard } : e)) }));

/** "Fill in from the words version": each place's passage, in order, while the list is empty. */
export function fillFromVersion(doc: DraftDoc, segmentKey: string, places: readonly EditChoice[]): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  if (!segment || liveEntries(segment).length > 0) return doc;
  return places.reduce((d, place) => addEntry(d, segmentKey, storedPassage(place)), doc);
}

/** A row that counts for the labels of its work: not in a removed set, not removed. */
const liveRows = (doc: DraftDoc): DraftSegment[] => doc.sets.filter((set) => !set.removed).flatMap((set) => set.segments).filter((row) => !row.removed);

/** The work a row names: its ID, or its own key for a work this save makes. Null when it names none. */
export const rowWork = (segment: DraftSegment): string | null => (segment.newWork ? `new:${segment.key}` : segment.values.workId === null ? null : `work:${segment.values.workId}`);

/** The new passages of the other live rows of the same work that a live entry or rendition names. */
export function otherNewPassages(doc: DraftDoc, segment: DraftSegment): DraftNewPassage[] {
  const work = rowWork(segment);
  if (work === null) return [];
  const own = new Set(lyricsOf(segment).newPassages.map((passage) => passage.key));
  const seen = new Set<string>();
  return liveRows(doc)
    .filter((row) => row.key !== segment.key && rowWork(row) === work)
    .flatMap((row) => dropUnusedPassages(lyricsOf(row)).newPassages)
    .filter((passage) => !own.has(passage.key) && !seen.has(passage.key) && !!seen.add(passage.key));
}

/**
 * The labels of the row's work that a new passage must not take (rule 34): the work's stored
 * passages (`workPassages`, a motif too), this row's new passages and the new passages of every
 * other live row of the same work in the draft.
 */
export function takenLabels(doc: DraftDoc, segment: DraftSegment, workPassages: ReadonlyArray<{ label: string; role?: string | null }>): Array<{ label: string; role?: string | null }> {
  return [...workPassages, ...lyricsOf(segment).newPassages, ...otherNewPassages(doc, segment)];
}

/**
 * The stored labels of a row's work that a new passage must not take (rule 34, HSA-394): its
 * passages and its motifs as read for the work the row names now (`read`, so a work picked in this
 * session counts), and the passages the page loaded for that work (`loaded`, which can hold a
 * passage the read missed). Pass the result to `nextPassageLabel` and `addNewPassage`.
 */
export function storedLabels(
  workId: number | null,
  read: { passages: ReadonlyArray<{ id: number; label: string; role?: string | null }>; motifs: ReadonlyArray<{ label: string; role: string | null }> },
  loaded: ReadonlyArray<{ id: number; workId: number; label: string }>,
): Array<{ label: string; role?: string | null }> {
  const more = loaded.filter((p) => p.workId === workId && !read.passages.some((k) => k.id === p.id));
  return [...read.passages, ...read.motifs, ...more];
}

/**
 * "+ New passage: verse 2": a plain passage of the row's work, made in the same save, covered at
 * the end of the list. Its label is the next of its role (`newPassageLabel`) that no passage of the
 * work takes, in the store or in the draft; `workPassages` are the work's stored passages.
 */
export function addNewPassage(doc: DraftDoc, segmentKey: string, role: LabelledRole, workPassages: ReadonlyArray<{ label: string; role?: string | null }>): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  if (!segment) return doc;
  const label = newPassageLabel(role, takenLabels(doc, segment, workPassages));
  const { key, seq } = newKey(doc, "psg");
  const made = withLyrics({ ...doc, seq }, segmentKey, (l) => ({ ...l, newPassages: [...l.newPassages, { key, label, role }] }));
  return addEntry(made, segmentKey, { ref: key, label });
}

/** The label the next new passage of a role would take on this row. */
export function nextPassageLabel(doc: DraftDoc, segment: DraftSegment, role: LabelledRole, workPassages: ReadonlyArray<{ label: string; role?: string | null }>): string {
  return newPassageLabel(role, takenLabels(doc, segment, workPassages));
}

/**
 * Cover a new passage that another row of the same work made in this draft. The row lists it too,
 * under the same key; the save makes it once (`lyricChanges`).
 */
export function addOtherNewPassage(doc: DraftDoc, segmentKey: string, passageKey: string): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  const found = segment ? otherNewPassages(doc, segment).find((passage) => passage.key === passageKey) : undefined;
  if (!found) return doc;
  const listed = withLyrics(doc, segmentKey, (l) => ({ ...l, newPassages: [...l.newPassages, found] }));
  return addEntry(listed, segmentKey, { ref: found.key, label: found.label });
}

/**
 * Remove a passage covered (×): the passage was left out. A new entry goes; a stored one stays,
 * marked removed, until the draft saves. A rendition that named it as "which time" names no time.
 */
export function leaveOut(doc: DraftDoc, segmentKey: string, entryKey: string): DraftDoc {
  return withLyrics(doc, segmentKey, (l) =>
    dropUnusedPassages({
      ...l,
      portion: l.portion.flatMap((e) => (e.key !== entryKey ? [e] : e.id === null ? [] : [{ ...e, removed: true }])),
      renditions: l.renditions.map((r) => (r.entryKey === entryKey ? { ...r, entryKey: null, clearedEntryKey: entryKey } : r)),
    }),
  );
}

/** Keep a stored entry the curator removed. A rendition that named it as "which time" names it again. */
export const keepEntry = (doc: DraftDoc, segmentKey: string, entryKey: string): DraftDoc =>
  withLyrics(doc, segmentKey, (l) => ({
    ...l,
    portion: l.portion.map((e) => (e.key === entryKey ? { ...e, removed: false } : e)),
    renditions: l.renditions.map((r) => {
      if (r.clearedEntryKey !== entryKey) return r;
      return { ...r, clearedEntryKey: undefined, entryKey: r.entryKey ?? entryKey };
    }),
  }));

/**
 * The row's work changed: every passage covered, every rendition that names a passage, and every
 * new passage belonged to the old work, so they go. A stored record stays, marked removed, so the
 * review shows it as removed; a new one goes. A rendition with no passage stays (HSA-372).
 * `ticks`: the words version goes too, so its variant ticks go (rule 28).
 */
export function clearPassages(lyrics: SegmentLyricsDraft, ticks = false): SegmentLyricsDraft {
  const drop = <T extends { id: number | null }>(records: T[]): T[] => records.flatMap((r) => (r.id === null ? [] : [{ ...r, removed: true }]));
  const named = (r: DraftRendition) => r.passage !== null || r.entryKey !== null;
  return {
    ...lyrics,
    portion: drop(lyrics.portion),
    ticks: ticks ? drop(lyrics.ticks) : lyrics.ticks,
    renditions: lyrics.renditions.flatMap((r) => (!named(r) || r.removed ? [{ ...r, entryKey: null, clearedEntryKey: undefined }] : drop([r]))),
    newPassages: [],
  };
}

/** Move a live entry to the index `to` among the live entries (drag). Removed entries keep their place in the list. */
export function moveEntryTo(doc: DraftDoc, segmentKey: string, entryKey: string, to: number): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  if (!segment) return doc;
  const live = liveEntries(segment);
  const order = moveItem(live, live.findIndex((e) => e.key === entryKey), to);
  if (order === live) return doc;
  let i = 0;
  return withLyrics(doc, segmentKey, (l) => ({ ...l, portion: l.portion.map((e) => (e.removed ? e : order[i++])) }));
}

/** Move a live entry one place up (-1) or down (1): Alt ↑ and Alt ↓. */
export function moveEntry(doc: DraftDoc, segmentKey: string, entryKey: string, step: -1 | 1): DraftDoc {
  const segment = segmentOf(doc, segmentKey);
  const at = segment ? liveEntries(segment).findIndex((e) => e.key === entryKey) : -1;
  return at < 0 ? doc : moveEntryTo(doc, segmentKey, entryKey, at + step);
}

/** The renditions that name an entry as "which time". */
export const renditionsOfEntry = (segment: DraftSegment, entryKey: string): DraftRendition[] => liveRenditions(segment).filter((r) => r.entryKey === entryKey);

// --- Renditions ---

/** The fields of a rendition the band edits. */
export type RenditionFields = Pick<DraftRendition, "description" | "passage" | "entryKey" | "change" | "wording" | "firstKnownFrom" | "origin" | "originCertainty" | "pageText" | "publicMark">;

/** "+ Add a rendition": a new one with an empty description, to be typed. */
export function addRendition(doc: DraftDoc, segmentKey: string): DraftDoc {
  const { key, seq } = newKey(doc, "rd");
  const rendition: DraftRendition = { key, id: null, rev: 0, description: "", passage: null, entryKey: null, change: null, wording: "", firstKnownFrom: null, origin: null, originCertainty: "CONFIRMED", removed: false };
  return withLyrics({ ...doc, seq }, segmentKey, (l) => ({ ...l, renditions: [...l.renditions, rendition] }));
}

/**
 * Change some fields of a rendition. A new passage drops "which time" when that entry covers
 * another passage, and the entry a × cleared, so "Keep" cannot give back a time of the old passage
 * (HSA-394). A cleared origin clears its how sure.
 */
export function patchRendition(doc: DraftDoc, segmentKey: string, key: string, patch: Partial<RenditionFields>): DraftDoc {
  return withLyrics(doc, segmentKey, (l) => {
    const renditions = l.renditions.map((r) => {
      if (r.key !== key) return r;
      const next: DraftRendition = { ...r, ...patch };
      if ("passage" in patch && next.passage?.ref !== r.passage?.ref) next.clearedEntryKey = undefined;
      const entry = l.portion.find((e) => e.key === next.entryKey);
      if (next.entryKey !== null && (!entry || entry.passage.ref !== next.passage?.ref)) next.entryKey = null;
      if (next.origin === null) next.originCertainty = "CONFIRMED";
      return next;
    });
    return dropUnusedPassages({ ...l, renditions });
  });
}

/** Remove a rendition (×), or keep a stored one again. A new one goes. */
export function removeRendition(doc: DraftDoc, segmentKey: string, key: string, removed = true): DraftDoc {
  return withLyrics(doc, segmentKey, (l) => dropUnusedPassages({ ...l, renditions: l.renditions.flatMap((r) => (r.key !== key ? [r] : r.id === null && removed ? [] : [{ ...r, removed }])) }));
}

/**
 * The choices of "which time" for a passage: each live entry that covers it, as "1st time",
 * "2nd time". None when the passage comes once or not at all: then "which time" is not asked.
 */
export function whichTimes(segment: DraftSegment, passage: LyricPassage | null): Array<{ key: string; label: string }> {
  if (!passage) return [];
  const times = liveEntries(segment).filter((e) => e.passage.ref === passage.ref);
  return times.length < 2 ? [] : times.map((e, i) => ({ key: e.key, label: whichTimeWords(i + 1) }));
}

// --- Kept drafts and saves ---

/**
 * A draft kept before the opened row edited the lyric records. Each segment without them takes
 * the stored segment's, or none for a new row, so nothing reads as changed.
 */
export function fillLyrics(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  const storedOf = new Map(stored.sets.flatMap((set) => set.segments.map((s) => [s.key, s.lyrics] as const)));
  return { ...doc, sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map((s) => (s.lyrics ? s : { ...s, lyrics: storedOf.get(s.key) ?? NO_LYRICS })) })) };
}

