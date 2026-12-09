import { diffLines, pageRows, yesNo, type Change, type ChangeLine } from "@/lib/changes/draft-change";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { recordingInUseWords } from "@/lib/data/wording/evidence";
import { capitalize, recordingRef } from "@/lib/data/wording/review";
import type { PanelFields } from "@/lib/records/edit-types";
import { changedFields, orNull } from "@/lib/records/edit-values";
import { panelValues } from "@/lib/records/panel-edits";
import { newKey, type DraftDoc } from "./draft";
import { rowRemoval } from "./draft-panels";
import type { EditChoice, EditRecording } from "./edit-types";

/**
 * The recordings of the show draft (HSA-360): one row for each recording, with every field the
 * show editor edits. A stored recording's notes, mentions, citations and outside IDs are in its
 * record panel (`rec-<id>`); a new one has no panel until it is saved. A recording that a citation
 * or a saved change names is not deleted: the database keeps both. Pure: no database, no React.
 */

export interface DraftRecording extends PanelFields {
  /** `rec-<id>` for a stored recording, `rec-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  recordingTypeId: number | null;
  /** The name of the type now picked ("SBD"); null for none. */
  typeLabel: string | null;
  taper: EditChoice | null;
  /** The length in whole minutes, as typed; empty for none. */
  length: string;
  inCirculation: boolean;
  featured: boolean;
  featuredText: string;
  /** The source as the uploader wrote it; empty for none. */
  source: string;
  recommended: boolean;
  showPlayer: boolean;
  /** Where each citation that names the stored recording is (read-only). */
  citedAt: string[];
  /** How many saved changes name the stored recording as their evidence (read-only). */
  evidenceOf: number;
  removed: boolean;
}

/** The recordings as the stored show has them. `types` gives the name of each type. */
export function draftOfRecordings(rows: EditRecording[], types: EditChoice[]): DraftRecording[] {
  return rows.map((r) => ({
    key: `rec-${r.id}`,
    id: r.id,
    rev: r.rev,
    recordingTypeId: r.recordingTypeId,
    typeLabel: types.find((t) => t.id === r.recordingTypeId)?.label ?? null,
    taper: r.taper,
    length: r.lengthMinutes === null ? "" : String(r.lengthMinutes),
    inCirculation: r.inCirculation,
    featured: r.featured,
    featuredText: r.featuredText ?? "",
    source: r.source ?? "",
    recommended: r.recommended,
    showPlayer: r.showPlayer,
    pageText: r.pageText,
    publicMark: r.publicMark,
    citedAt: r.citedAt,
    evidenceOf: r.evidenceOf,
    removed: false,
  }));
}

const recordingsOf = (doc: DraftDoc): DraftRecording[] => doc.recordings ?? [];

/** The key the next new recording of the draft gets: `addRecording` uses it, so the editor can open the row it made. */
export const nextRecordingKey = (doc: DraftDoc): string => newKey(doc, "rec").key;

/** A new recording: no type, no taper, no length, in circulation, not featured, and a new record's page text and public mark. */
export function addRecording(doc: DraftDoc): DraftDoc {
  const { key, seq } = newKey(doc, "rec");
  const recording: DraftRecording = {
    key,
    id: null,
    rev: 0,
    recordingTypeId: null,
    typeLabel: null,
    taper: null,
    length: "",
    inCirculation: true,
    featured: false,
    featuredText: "",
    source: "",
    recommended: false,
    showPlayer: false,
    ...NEW_RECORD_PANEL_FIELDS,
    citedAt: [],
    evidenceOf: 0,
    removed: false,
  };
  return { ...doc, seq, recordings: [...recordingsOf(doc), recording] };
}

export const patchRecording = (doc: DraftDoc, key: string, patch: Partial<Omit<DraftRecording, "key" | "id" | "rev">>): DraftDoc => ({
  ...doc,
  recordings: recordingsOf(doc).map((r) => (r.key === key ? { ...r, ...patch } : r)),
});

/** A new recording leaves the draft; a stored one stays, marked removed, until the draft saves. */
export function removeRecording(doc: DraftDoc, key: string, removed = true): DraftDoc {
  const recording = recordingsOf(doc).find((r) => r.key === key);
  if (!recording) return doc;
  return recording.id === null ? { ...doc, recordings: recordingsOf(doc).filter((r) => r.key !== key) } : patchRecording(doc, key, { removed });
}

/** A draft kept before the recordings were edited here opens with the stored ones. */
export const fillRecordings = (doc: DraftDoc, stored: DraftDoc): DraftDoc => (doc.recordings ? doc : { ...doc, recordings: stored.recordings });

/** The recording's name in a review title or a panel's words: "the SBD recording #12". */
export const recordingWords = (r: Pick<DraftRecording, "typeLabel" | "id">): string => `the ${recordingRef(r.typeLabel, r.id)}`;

/** The saved recordings a citation can name: the ones the draft deletes are left out, as the save would fail. */
export const citableRecordings = (choices: EditChoice[], recordings: DraftRecording[] | undefined): EditChoice[] =>
  choices.filter((c) => !(recordings ?? []).some((r) => r.id === c.id && r.removed));

/** The length as stored: null for none, or a message for a value that is not whole minutes. */
export function lengthValue(text: string): { ok: true; minutes: number | null } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, minutes: null };
  const minutes = Number(trimmed);
  return /^\d+$/.test(trimmed) && minutes >= 1 && minutes <= 100000 ? { ok: true, minutes } : { ok: false, error: "Length: enter the minutes as a whole number, such as 90." };
}

const lengthWords = (text: string): string | null => {
  const parsed = lengthValue(text);
  return parsed.ok ? (parsed.minutes === null ? null : `${parsed.minutes} min`) : orNull(text);
};

/**
 * The one line of a recording in the Recordings section: type · taper (else the systems of its
 * outside IDs, `sources`) · length · in circulation · featured.
 */
export function recordingLine(r: DraftRecording, sources: string[] = []): string {
  const by = r.taper ? `taper ${r.taper.label}` : sources.length > 0 ? sources.join(", ") : "no taper";
  return [r.typeLabel ?? "Type not known", by, lengthWords(r.length) ?? "length not known", r.inCirculation ? "in circulation" : "not in circulation", ...(r.featured ? ["featured"] : [])].join(" · ");
}

/**
 * Why a stored recording cannot be deleted, in words, or null when it can: the citations that
 * name it, with where each is, and the saved changes that name it as their evidence.
 */
export function deleteRefusal(r: Pick<DraftRecording, "id" | "citedAt" | "evidenceOf">): string | null {
  return r.id === null ? null : recordingInUseWords(r);
}

/** The stored columns of a recording, as the shared save names them. */
function recordingFields(showId: number, r: DraftRecording): Record<string, unknown> {
  const length = lengthValue(r.length);
  return {
    showId,
    recordingTypeId: r.recordingTypeId,
    taperId: r.taper?.id ?? null,
    lengthMinutes: length.ok ? length.minutes : null,
    inCirculation: r.inCirculation,
    featured: r.featured,
    featuredText: orNull(r.featuredText),
    source: orNull(r.source),
    recommended: r.recommended,
    showPlayer: r.showPlayer,
    ...panelValues(r),
  };
}

/** The review rows of a recording, in the order of its form. */
function recordingRows(r: DraftRecording): Array<[string, string | null]> {
  return [
    ["Type", r.typeLabel],
    ["Taper", r.taper?.label ?? null],
    ["Length", lengthWords(r.length)],
    ["In circulation", yesNo(r.inCirculation)],
    ["Featured", yesNo(r.featured)],
    ["Featured text", orNull(r.featuredText)],
    ["Source", orNull(r.source)],
    ["Recommended", yesNo(r.recommended)],
    ["Show player", yesNo(r.showPlayer)],
    ...pageRows(r),
  ];
}

const titleOf = (r: DraftRecording) => `Recording: ${capitalize(recordingRef(r.typeLabel, r.id))}`;

/**
 * The changes of the draft's recordings: a new one is a create, a changed one an update of the
 * columns that differ, a removed one a delete that takes its notes, mentions, citations and
 * outside IDs (`rowRemoval`). A removal the database would refuse carries the refusal as its error.
 */
export function recordingChanges(base: DraftDoc, work: DraftDoc): Change[] {
  const baseOf = new Map(recordingsOf(base).map((r) => [r.key, r]));
  const out: Change[] = [];
  for (const r of recordingsOf(work)) {
    const old = baseOf.get(r.key);
    const title = titleOf(r);
    const length = lengthValue(r.length);
    const problem = !length.ok && !r.removed ? { error: length.error } : {};
    if (r.id === null) {
      if (r.removed) continue;
      const lines: ChangeLine[] = diffLines(recordingRows(r).map(([field, value]) => [field, null, value]));
      out.push({ key: r.key, kind: "new", title, lines, edits: [{ op: "create", type: "Recording", fields: recordingFields(work.showId, r) }], needs: [], ...problem });
      continue;
    }
    if (!old) continue;
    if (r.removed) {
      const refusal = deleteRefusal(r);
      const removal = rowRemoval(base, r.key, title, { field: "Recording", before: recordingLine(old), after: null }, { type: "Recording", id: r.id, rev: old.rev }, work);
      out.push(refusal ? { ...removal, error: refusal } : removal);
      continue;
    }
    const fields = changedFields(recordingFields(work.showId, r), recordingFields(work.showId, old));
    if (Object.keys(fields).length === 0 && !problem.error) continue;
    const now = recordingRows(r);
    const lines = diffLines(recordingRows(old).map(([field, before], i) => [field, before, now[i][1]]));
    out.push({ key: r.key, kind: "changed", title, lines, edits: [{ op: "update", type: "Recording", id: r.id, rev: old.rev, fields }], needs: [], ...problem });
  }
  return out;
}
