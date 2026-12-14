import { versionInUseWords } from "@/lib/data/wording/passages";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import type { ChangeLine, Choice, PanelFields } from "@/lib/records/edit-types";
import type { DraftPanel, PanelFacts } from "@/lib/records/record-panel";
import type { RailRendition, StoredVariant, VariantDraft } from "./variant-types";

export type { PassageChange, RailRendition, StoredVariant, UsedAtRow, VariantDraft, VariantFields, VariantPassageDraft } from "./variant-types";

/**
 * The draft of a work's lyric page (HSA-369): its versions of the words and of the tune, what
 * each is based on, and which one is shown by default. The page holds one working copy and the
 * base it started from; `lyricsChanges` (draft-changes.ts) compares them and returns the changes
 * for the shared save, in the shape of the MCP tools. Pure functions: no database, no React.
 *
 * This module never imports the show editor's code (`src/lib/shows/`): the two drafts share only
 * the neutral change shapes of `src/lib/changes/draft-change.ts`.
 */

export type VersionOf = "WORDS" | "TUNE";
/** Where a words version's words are taken from (rule 27); empty when not known. */
export type WordsFrom = "" | "BOOK" | "PERFORMANCES";

/** A picked record: a person, a band or a source. */
export interface Picked {
  id: number;
  label: string;
}

/** The person or band a version is first known from (item 100: one or the other). */
export interface FirstKnown extends Picked {
  kind: "person" | "band";
}

/** One "based on" entry of a version: the other version of the work it is based on (item 25). */
export interface BasisDraft {
  /** `basis-<id>`, or `basis-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  /** The key of the version it is based on. */
  basedOnKey: string;
  removed: boolean;
  /** The key of the version whose delete took this entry: Undo of that delete brings it back. */
  removedWith?: string;
}

/** The facts of a version that the page edits. */
export interface VersionFields extends PanelFields {
  name: string;
  /** The name on the setlist, where it differs (item 26); empty for none. */
  displayName: string;
  versionOf: VersionOf;
  /** The one date box (`parseDateText`); empty when not known. */
  date: string;
  dateAsWritten: string;
  dateCertainty: string;
  firstKnownFrom: FirstKnown | null;
  firstKnownFromCertainty: string;
  changedBy: Picked | null;
  changedByCertainty: string;
  evidenceKindId: number | null;
  wordsFrom: WordsFrom;
  /** The book, when the words are taken from a book. */
  wordsSource: Picked | null;
  /** The page in that book, as written. */
  wordsPlace: string;
  wordingReviewed: boolean;
  wordingPublic: boolean;
}

/** A passage's role (item 28): not set, or one of the five. */
export type PassageRole = "" | "VERSE" | "CHORUS" | "REFRAIN" | "BRIDGE" | "OTHER";

/** One place of a version (`VersionPassage`, HSA-370): the passage sung there and its words. The list's order is the sung order. */
export interface PlaceDraft extends PanelFields {
  /** `place-<id>`, or `place-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  /** The stored position; 0 for a new place. The save numbers the places (`uniquePositions`). */
  position: number;
  /** The key of its passage; null while a new place has none. A repeat names an earlier place's passage. */
  passageKey: string | null;
  wording: string;
  startsStanza: boolean;
}

/** One passage of the work (HSA-370): a fixed passage, which places, rows and variants point at. */
export interface PassageDraft extends PanelFields {
  /** `pas-<id>`, or `pas-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  /** "verse 2", "chorus": a role and a number, never the opening words. Code proposes it (`proposeLabels`). */
  label: string;
  role: PassageRole;
  description: string;
  /** A stored passage the curator deleted: it stays in the list until the draft saves. */
  removed: boolean;
}

export interface VersionDraft extends VersionFields {
  /** `ver-<id>`, or `ver-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  basedOn: BasisDraft[];
  /** Its places in the sung order (HSA-370). */
  places: PlaceDraft[];
  /** A stored version the curator deleted: it stays in the list until the draft saves. */
  removed: boolean;
}

export interface LyricsDoc {
  workId: number;
  workRev: number;
  /** The key of the version shown by default (`Work.displayVersionId`); null for none. */
  displayKey: string | null;
  /** Item 192: the curator's mark that the lyrics are done. A draft kept before HSA-529 has none: no change. */
  lyricsGroomed?: boolean;
  versions: VersionDraft[];
  /** The work's passages (HSA-370). */
  passages: PassageDraft[];
  /** The variants of its words versions (HSA-371). */
  variants: VariantDraft[];
  /** The record panel of each stored version, place, passage and variant, by its key: notes, mentions and citations. */
  panels: Record<string, DraftPanel>;
  /** Counts the new records, so each new key is unique. */
  seq: number;
}

/** A stored place, as the page reads it. */
export interface StoredPlace extends PanelFields {
  id: number;
  rev: number;
  position: number;
  passageId: number;
  wording: string;
  startsStanza: boolean;
}

/** One row that uses a passage (HSA-370): its line by song, the link to it in the show editor, and how it uses the passage. */
export interface PassageRow {
  segmentId: number;
  /** "1981-03-14 · Test Band · Test Song": the line of rule 32's refusal. */
  line: string;
  href: string;
  /** The record by which it uses the passage: `PortionEntry`, `Rendition`, `VocalEntry` or `Appearance`. */
  through: string;
}

/** A stored passage, as the page reads it: its facts and where it is used. */
export interface StoredPassage extends PanelFields {
  id: number;
  rev: number;
  label: string;
  role: PassageRole;
  description: string;
  uses: {
    /** The rows that use it, in show order: a row with two links is listed twice. */
    rows: PassageRow[];
    variants: Array<{ id: number; name: string; version: string }>;
    credits: number;
  };
}

/** A stored version, as the page reads it: its facts, what it is based on, and what the page shows but does not edit. */
export interface StoredVersion extends VersionFields {
  id: number;
  rev: number;
  basedOn: Array<{ id: number; rev: number; basedOnId: number }>;
  /** Its places in order (HSA-370). */
  places: StoredPlace[];
  /** What uses the version: a delete waits until none does. */
  uses: { rows: number; places: number; variants: number };
  /** The sources that carry the version, each with its place (`SourceWork`). Read-only. */
  carriedBy: Array<{ sourceId: number; label: string; place: string | null }>;
}

/** What the lyric page reads: the work, its versions with their panels, and the choices. */
export interface LyricsEditData {
  workId: number;
  workRev: number;
  title: string;
  /** The work's public page, or null when readers do not see it. The page's read gives it; a draft does not need it. */
  publicHref?: string | null;
  displayVersionId: number | null;
  /** Item 192: the curator's "Lyrics groomed" mark. */
  lyricsGroomed: boolean;
  versions: StoredVersion[];
  /** The fixed passages of the work (HSA-370); motifs are not edited here. */
  passages: StoredPassage[];
  /** The variants of its versions (HSA-371), in the order they were made. */
  variants: StoredVariant[];
  /** The renditions of its rows, by show date (HSA-371). */
  renditions: RailRendition[];
  /** The panel of each stored version, place, passage and variant, under `ver-<id>`, `place-<id>`, `pas-<id>` and `var-<id>`. */
  panels: Record<string, DraftPanel & { facts: PanelFacts }>;
  referenceKinds: Choice[];
  evidenceKinds: Choice[];
  /** The recordings of the shows whose rows use the work: what a citation can name as its recording. */
  recordings: Choice[];
  /** The newest changes of the work and its versions, for the History tab. */
  history: ChangeLine[];
}

/** What the save sends for a record of the draft: the ID of a stored one, or the `ref` of a new one. */
export const valueOf = (record: { id: number | null; key: string }): number | { ref: string } => (record.id === null ? { ref: record.key } : record.id);

export const versionKey = (id: number): string => `ver-${id}`;
const basisKey = (id: number): string => `basis-${id}`;
export const placeKey = (id: number): string => `place-${id}`;
export const passageKey = (id: number): string => `pas-${id}`;
export const variantKey = (id: number): string => `var-${id}`;
export const variantPassageKey = (id: number): string => `vpas-${id}`;

/** A kept draft from before places and passages (HSA-370) or variants (HSA-371) joined the page is not restored. */
export const isCurrentDoc = (doc: unknown): boolean =>
  doc !== null &&
  typeof doc === "object" &&
  Array.isArray((doc as LyricsDoc).passages) &&
  Array.isArray((doc as LyricsDoc).variants) &&
  ((doc as LyricsDoc).versions ?? []).every((version) => Array.isArray(version.places));

/** A version's name in words: its name, or "the new version" while it has none. */
export const versionName = (version: Pick<VersionDraft, "name">): string => version.name.trim() || "the new version";

export function draftOfLyrics(data: LyricsEditData): LyricsDoc {
  return {
    workId: data.workId,
    workRev: data.workRev,
    displayKey: data.displayVersionId === null ? null : versionKey(data.displayVersionId),
    lyricsGroomed: data.lyricsGroomed,
    versions: data.versions.map((stored) => ({
      ...fieldsOf(stored),
      key: versionKey(stored.id),
      id: stored.id,
      rev: stored.rev,
      basedOn: stored.basedOn.map((basis) => ({ key: basisKey(basis.id), id: basis.id, rev: basis.rev, basedOnKey: versionKey(basis.basedOnId), removed: false })),
      places: stored.places.map((place) => ({
        key: placeKey(place.id),
        id: place.id,
        rev: place.rev,
        position: place.position,
        passageKey: passageKey(place.passageId),
        wording: place.wording,
        startsStanza: place.startsStanza,
        pageText: place.pageText,
        publicMark: place.publicMark,
      })),
      removed: false,
    })),
    passages: data.passages.map((passage) => ({
      key: passageKey(passage.id),
      id: passage.id,
      rev: passage.rev,
      label: passage.label,
      role: passage.role,
      description: passage.description,
      pageText: passage.pageText,
      publicMark: passage.publicMark,
      removed: false,
    })),
    variants: data.variants.map((variant) => ({
      key: variantKey(variant.id),
      id: variant.id,
      rev: variant.rev,
      versionKey: versionKey(variant.versionId),
      name: variant.name,
      description: variant.description,
      firstKnownFrom: variant.firstKnownFrom,
      origin: variant.origin,
      originCertainty: variant.originCertainty,
      pageText: variant.pageText,
      publicMark: variant.publicMark,
      passages: variant.passages.map((change) => ({ key: variantPassageKey(change.id), id: change.id, rev: change.rev, passageKey: passageKey(change.passageId), change: change.change, wording: change.wording })),
      removed: false,
    })),
    panels: Object.fromEntries(Object.entries(data.panels).map(([key, panel]) => [key, { entityId: panel.entityId, notes: panel.notes, mentions: panel.mentions, citations: panel.citations }])),
    seq: 0,
  };
}

/** The facts of a version that the page edits, and no more. */
export function fieldsOf(version: VersionFields): VersionFields {
  const fields: VersionFields = { ...NEW_VERSION_FIELDS };
  for (const name of Object.keys(NEW_VERSION_FIELDS) as Array<keyof VersionFields>) Object.assign(fields, { [name]: version[name] });
  return fields;
}

/** The facts of a new version: nothing known yet, a new record's page text and public mark. */
export const NEW_VERSION_FIELDS: VersionFields = {
  name: "",
  displayName: "",
  versionOf: "WORDS",
  date: "",
  dateAsWritten: "",
  dateCertainty: "CONFIRMED",
  firstKnownFrom: null,
  firstKnownFromCertainty: "CONFIRMED",
  changedBy: null,
  changedByCertainty: "CONFIRMED",
  evidenceKindId: null,
  wordsFrom: "",
  wordsSource: null,
  wordsPlace: "",
  wordingReviewed: false,
  wordingPublic: false,
  ...NEW_RECORD_PANEL_FIELDS,
};

const patchOf = (doc: LyricsDoc, key: string, change: (version: VersionDraft) => VersionDraft): LyricsDoc => ({
  ...doc,
  versions: doc.versions.map((version) => (version.key === key ? change(version) : version)),
});

/** Add a new version of the words or of the tune. Returns the draft and the new version's key. */
export function addVersion(doc: LyricsDoc, versionOf: VersionOf): { doc: LyricsDoc; key: string } {
  const seq = doc.seq + 1;
  const key = `ver-new${seq}`;
  const version: VersionDraft = { ...NEW_VERSION_FIELDS, versionOf, key, id: null, rev: 0, basedOn: [], places: [], removed: false };
  return { doc: { ...doc, versions: [...doc.versions, version], seq }, key };
}

/**
 * Change facts of one version. A tune version has no "words taken from" (rule 27), so changing a
 * version to the tune clears it; a source or a page only goes with a book.
 */
export function patchVersion(doc: LyricsDoc, key: string, patch: Partial<VersionFields>): LyricsDoc {
  return patchOf(doc, key, (version) => {
    const next = { ...version, ...patch };
    if (next.versionOf === "TUNE") return { ...next, wordsFrom: "", wordsSource: null, wordsPlace: "" };
    if (next.wordsFrom !== "BOOK") return { ...next, wordsSource: null, wordsPlace: "" };
    return next;
  });
}

/** The versions a version can be based on: the work's other versions that stay. */
export const basisChoices = (doc: LyricsDoc, key: string): VersionDraft[] =>
  doc.versions.filter((other) => other.key !== key && !other.removed && !doc.versions.find((v) => v.key === key)?.basedOn.some((b) => !b.removed && b.basedOnKey === other.key));

/** Base a version on another one. A stored entry removed in the draft comes back, so remove and add is no change. */
export function addBasis(doc: LyricsDoc, key: string, basedOnKey: string): LyricsDoc {
  const seq = doc.seq + 1;
  let made = false;
  const next = patchOf(doc, key, (version) => {
    if (version.basedOn.some((b) => !b.removed && b.basedOnKey === basedOnKey)) return version;
    const stored = version.basedOn.find((b) => b.removed && b.basedOnKey === basedOnKey);
    if (stored) return { ...version, basedOn: version.basedOn.map((b) => (b === stored ? { ...b, removed: false, removedWith: undefined } : b)) };
    made = true;
    return { ...version, basedOn: [...version.basedOn, { key: `basis-new${seq}`, id: null, rev: 0, basedOnKey, removed: false }] };
  });
  return made ? { ...next, seq } : next;
}

/** Take a "based on" entry off a version: a new one leaves the list, a stored one is marked removed. */
export function removeBasis(doc: LyricsDoc, key: string, basisKey: string): LyricsDoc {
  return patchOf(doc, key, (version) => ({
    ...version,
    basedOn: version.basedOn.flatMap((b) => (b.key !== basisKey ? [b] : b.id === null ? [] : [{ ...b, removed: true }])),
  }));
}

/** Choose the version shown by default (`Work.displayVersionId`); null for none. */
export const setDisplay = (doc: LyricsDoc, key: string | null): LyricsDoc => ({ ...doc, displayKey: key });

/** Set or clear the curator's "Lyrics groomed" mark (`Work.lyricsGroomed`, item 192). */
export const setGroomed = (doc: LyricsDoc, lyricsGroomed: boolean): LyricsDoc => ({ ...doc, lyricsGroomed });

/**
 * Delete a version. A new one leaves the draft; a stored one is marked removed and stays in the
 * list until the draft saves. The "based on" entries that name it go with it, and it stops being
 * the version shown by default.
 */
export function removeVersion(doc: LyricsDoc, key: string): LyricsDoc {
  const target = doc.versions.find((version) => version.key === key);
  if (!target) return doc;
  const versions = doc.versions.flatMap((version) => {
    if (version.key === key) return version.id === null ? [] : [{ ...version, removed: true }];
    const basedOn = version.basedOn.flatMap((b) => (b.basedOnKey !== key || b.removed ? [b] : b.id === null ? [] : [{ ...b, removed: true, removedWith: key }]));
    return [{ ...version, basedOn }];
  });
  // A new variant of the version goes with it; a stored version with variants waits (`deleteRefusal`).
  const variants = doc.variants.filter((variant) => variant.versionKey !== key || variant.id !== null);
  return { ...doc, versions, variants, displayKey: doc.displayKey === key ? null : doc.displayKey };
}

/** Bring back a stored version deleted in the draft, with the "based on" entries its delete took. */
export function restoreVersion(doc: LyricsDoc, key: string, base: LyricsDoc): LyricsDoc {
  const versions = doc.versions.map((version) => {
    if (version.key === key) return { ...version, removed: false };
    return { ...version, basedOn: version.basedOn.map((b) => (b.removedWith === key ? { ...b, removed: false, removedWith: undefined } : b)) };
  });
  // It is the default again when it was the stored default and no other version took its place.
  const displayKey = doc.displayKey === null && base.displayKey === key ? key : doc.displayKey;
  return { ...doc, versions, displayKey };
}

/** Why a version cannot be deleted: the wording module's words, the same as the save's refusal (HSA-369). */
export const deleteRefusal = (uses: StoredVersion["uses"] | undefined): string | null => (uses ? versionInUseWords(uses) : null);

/** Change one version's record panel: its notes, mentions and citations. */
export function patchPanel(doc: LyricsDoc, key: string, change: (panel: DraftPanel, newKey: (kind: string) => string) => DraftPanel): LyricsDoc {
  const panel = doc.panels[key];
  if (!panel) return doc;
  let seq = doc.seq;
  const next = change(panel, (kind) => `${kind}-new${++seq}`);
  return { ...doc, panels: { ...doc.panels, [key]: next }, seq };
}
