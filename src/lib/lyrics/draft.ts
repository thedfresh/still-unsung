import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import type { ChangeLine, Choice, PanelFields } from "@/lib/records/edit-types";
import type { DraftPanel, PanelFacts } from "@/lib/records/record-panel";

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

export interface VersionDraft extends VersionFields {
  /** `ver-<id>`, or `ver-new<n>`. */
  key: string;
  id: number | null;
  rev: number;
  basedOn: BasisDraft[];
  /** A stored version the curator deleted: it stays in the list until the draft saves. */
  removed: boolean;
}

export interface LyricsDoc {
  workId: number;
  workRev: number;
  /** The key of the version shown by default (`Work.displayVersionId`); null for none. */
  displayKey: string | null;
  versions: VersionDraft[];
  /** The record panel of each stored version, by its key: notes, mentions and citations. */
  panels: Record<string, DraftPanel>;
  /** Counts the new records, so each new key is unique. */
  seq: number;
}

/** A stored version, as the page reads it: its facts, what it is based on, and what the page shows but does not edit. */
export interface StoredVersion extends VersionFields {
  id: number;
  rev: number;
  basedOn: Array<{ id: number; rev: number; basedOnId: number }>;
  /** What uses the version: a delete waits until none does. */
  uses: { rows: number; places: number; variants: number };
  /** The sources that carry the version, each with its place (`SourceWork`). Read-only. */
  carriedBy: Array<{ sourceId: number; label: string; place: string | null }>;
  /** Its variants, for the rail: each with where it is used. */
  variants: Array<{ id: number; name: string; usedAtWords: string }>;
}

/** What the lyric page reads: the work, its versions with their panels, and the choices. */
export interface LyricsEditData {
  workId: number;
  workRev: number;
  title: string;
  displayVersionId: number | null;
  versions: StoredVersion[];
  /** The passages of the work, for the left column's list (HSA-370 edits them). */
  passages: Array<{ id: number; label: string; role: string | null; places: number }>;
  /** The panel of each stored version, under `ver-<id>`. */
  panels: Record<string, DraftPanel & { facts: PanelFacts }>;
  referenceKinds: Choice[];
  evidenceKinds: Choice[];
  /** The recordings of the shows whose rows use the work: what a citation can name as its recording. */
  recordings: Choice[];
  /** The newest changes of the work and its versions, for the History tab. */
  history: ChangeLine[];
}

export const versionKey = (id: number): string => `ver-${id}`;
const basisKey = (id: number): string => `basis-${id}`;

/** A version's name in words: its name, or "the new version" while it has none. */
export const versionName = (version: Pick<VersionDraft, "name">): string => version.name.trim() || "the new version";

export function draftOfLyrics(data: LyricsEditData): LyricsDoc {
  return {
    workId: data.workId,
    workRev: data.workRev,
    displayKey: data.displayVersionId === null ? null : versionKey(data.displayVersionId),
    versions: data.versions.map((stored) => ({
      ...fieldsOf(stored),
      key: versionKey(stored.id),
      id: stored.id,
      rev: stored.rev,
      basedOn: stored.basedOn.map((basis) => ({ key: basisKey(basis.id), id: basis.id, rev: basis.rev, basedOnKey: versionKey(basis.basedOnId), removed: false })),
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
  const version: VersionDraft = { ...NEW_VERSION_FIELDS, versionOf, key, id: null, rev: 0, basedOn: [], removed: false };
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
  return { ...doc, versions, displayKey: doc.displayKey === key ? null : doc.displayKey };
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

/** Why a version cannot be deleted, in words; null when it can. Rows, places and variants keep it (HSA-369). */
export function deleteRefusal(uses: StoredVersion["uses"] | undefined): string | null {
  if (!uses) return null;
  const parts = [
    ...(uses.rows ? [`${uses.rows} ${uses.rows === 1 ? "row" : "rows"}`] : []),
    ...(uses.places ? [`${uses.places} ${uses.places === 1 ? "place" : "places"}`] : []),
    ...(uses.variants ? [`${uses.variants} ${uses.variants === 1 ? "variant" : "variants"}`] : []),
  ];
  if (parts.length === 0) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `It cannot be deleted while it is used by ${list}.`;
}

/** Change one version's record panel: its notes, mentions and citations. */
export function patchPanel(doc: LyricsDoc, key: string, change: (panel: DraftPanel, newKey: (kind: string) => string) => DraftPanel): LyricsDoc {
  const panel = doc.panels[key];
  if (!panel) return doc;
  let seq = doc.seq;
  const next = change(panel, (kind) => `${kind}-new${++seq}`);
  return { ...doc, panels: { ...doc.panels, [key]: next }, seq };
}
