import { passageInUseHead, passageInUseWords, passageRecordName } from "@/lib/data/wording/passages";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import type { LyricsDoc, PassageDraft, PassageRole, PlaceDraft, StoredPassage, VariantDraft, VersionDraft } from "./draft";
import { proposeLabels, type Relabel } from "./labels";

/**
 * The places of a version and the passages of a work, on the lyric page's draft (HSA-370). A place
 * is one stanza of a version in the sung order: its passage and its words. A repeat is a place
 * that picks an earlier passage; a repeat whose words change is still the same passage. Pure
 * functions: no database, no React. `lyricsChanges` (draft-changes.ts) turns them into changes.
 */

const patchVersionOf = (doc: LyricsDoc, versionKey: string, change: (version: VersionDraft) => VersionDraft): LyricsDoc => ({
  ...doc,
  versions: doc.versions.map((version) => (version.key === versionKey ? change(version) : version)),
});

const patchPlaces = (doc: LyricsDoc, versionKey: string, change: (places: PlaceDraft[]) => PlaceDraft[]): LyricsDoc =>
  patchVersionOf(doc, versionKey, (version) => ({ ...version, places: change(version.places) }));

/** The facts of a place that the page edits. */
export type PlaceFields = Pick<PlaceDraft, "passageKey" | "wording" | "startsStanza" | "pageText" | "publicMark">;

/** Change one place: its passage, its words, whether it starts a printed stanza, its page text or public mark. */
export function patchPlace(doc: LyricsDoc, versionKey: string, key: string, patch: Partial<PlaceFields>): LyricsDoc {
  return patchPlaces(doc, versionKey, (places) => places.map((place) => (place.key === key ? { ...place, ...patch } : place)));
}

const newPlace = (key: string, passageKey: string | null, wording = ""): PlaceDraft => ({ key, id: null, rev: 0, position: 0, passageKey, wording, startsStanza: true, ...NEW_RECORD_PANEL_FIELDS });

/** Insert a new place after `afterKey`, or first when it is null. It has no passage until one is picked. Returns its key. */
export function insertPlace(doc: LyricsDoc, versionKey: string, afterKey: string | null, passageKey: string | null = null): { doc: LyricsDoc; key: string } {
  const seq = doc.seq + 1;
  const key = `place-new${seq}`;
  const next = patchPlaces(doc, versionKey, (places) => {
    const at = afterKey === null ? 0 : places.findIndex((place) => place.key === afterKey) + 1;
    return [...places.slice(0, at), newPlace(key, passageKey), ...places.slice(at)];
  });
  return { doc: { ...next, seq }, key };
}

/** Remove a place. Its passage stays: a passage goes only by its own delete. */
export const removePlace = (doc: LyricsDoc, versionKey: string, key: string): LyricsDoc => patchPlaces(doc, versionKey, (places) => places.filter((place) => place.key !== key));

/** Move a place one step up (-1) or down (+1). At either end nothing moves. */
export function movePlace(doc: LyricsDoc, versionKey: string, key: string, step: -1 | 1): LyricsDoc {
  return patchPlaces(doc, versionKey, (places) => {
    const at = places.findIndex((place) => place.key === key);
    const to = at + step;
    if (at < 0 || to < 0 || to >= places.length) return places;
    const out = [...places];
    [out[at], out[to]] = [out[to], out[at]];
    return out;
  });
}

/** Move a place to the index `to` (a drag). */
export function movePlaceTo(doc: LyricsDoc, versionKey: string, key: string, to: number): LyricsDoc {
  return patchPlaces(doc, versionKey, (places) => {
    const moving = places.find((place) => place.key === key);
    if (!moving) return places;
    const rest = places.filter((place) => place !== moving);
    const at = Math.max(0, Math.min(to, rest.length));
    return [...rest.slice(0, at), moving, ...rest.slice(at)];
  });
}

/** The lines of a place's words. */
export const linesOf = (wording: string): string[] => wording.split("\n");

/** The other places, in every version of the draft, that sit at the same passage as this place. */
export function otherPlacesOf(doc: LyricsDoc, versionKey: string, key: string): Array<{ versionKey: string; place: PlaceDraft }> {
  const place = doc.versions.find((v) => v.key === versionKey)?.places.find((p) => p.key === key);
  if (!place || place.passageKey === null) return [];
  return doc.versions.filter((v) => !v.removed).flatMap((v) => v.places.filter((p) => p.passageKey === place.passageKey && p.key !== key).map((p) => ({ versionKey: v.key, place: p })));
}

/**
 * Split a place into two passages before line `atLine` (counted from 0). The first part keeps the
 * passage; the second part becomes a new passage, with the same role, at a new place just below.
 * When the passage sits at other places, `alsoOthers` splits each of them at the same line too,
 * onto the same new passage; otherwise (the default) they keep the passage whole.
 */
export function splitPlace(doc: LyricsDoc, versionKey: string, key: string, atLine: number, alsoOthers = false): LyricsDoc {
  const place = doc.versions.find((v) => v.key === versionKey)?.places.find((p) => p.key === key);
  const lines = place ? linesOf(place.wording) : [];
  if (!place || atLine <= 0 || atLine >= lines.length) return doc;
  const original = doc.passages.find((p) => p.key === place.passageKey);
  let seq = doc.seq + 1;
  const passage: PassageDraft = { key: `pas-new${seq}`, id: null, rev: 0, label: "", role: original?.role ?? "", description: "", removed: false, ...NEW_RECORD_PANEL_FIELDS };
  const targets = [{ versionKey, place }, ...(alsoOthers ? otherPlacesOf(doc, versionKey, key).filter((t) => linesOf(t.place.wording).length > atLine) : [])];
  const versions = doc.versions.map((version) => {
    if (!targets.some((t) => t.versionKey === version.key)) return version;
    const places = version.places.flatMap((p) => {
      if (!targets.some((t) => t.versionKey === version.key && t.place.key === p.key)) return [p];
      const own = linesOf(p.wording);
      const cut = atLine;
      seq += 1;
      const second = { ...newPlace(`place-new${seq}`, passage.key, own.slice(cut).join("\n")), startsStanza: false };
      return [{ ...p, wording: own.slice(0, cut).join("\n") }, second];
    });
    return { ...version, places };
  });
  return { ...doc, versions, passages: [...doc.passages, passage], seq };
}

/**
 * Join a place with the next place: one place at the first passage, holding both places' words.
 * The second passage goes too when nothing else uses it: no other place, and no stored row,
 * variant or credit (`stored`).
 */
export function joinPlaces(doc: LyricsDoc, versionKey: string, key: string, stored: readonly StoredPassage[]): LyricsDoc {
  const places = doc.versions.find((v) => v.key === versionKey)?.places ?? [];
  const at = places.findIndex((p) => p.key === key);
  const next = places[at + 1];
  if (at < 0 || !next) return doc;
  const joined = { ...places[at], wording: [places[at].wording, next.wording].filter((w) => w !== "").join("\n") };
  let out = patchPlaces(doc, versionKey, (list) => list.flatMap((p) => (p.key === next.key ? [] : p.key === key ? [joined] : [p])));
  const second = next.passageKey;
  const stillPlaced = out.versions.some((v) => !v.removed && v.places.some((p) => p.passageKey === second));
  if (second !== null && second !== joined.passageKey && !stillPlaced) {
    const passage = out.passages.find((p) => p.key === second);
    if (passage && passageDeleteRefusal(out, passage, stored) === null) out = removePassage(out, second);
  }
  return out;
}

/** The facts of a passage that the page edits. */
export type PassageFields = Pick<PassageDraft, "label" | "role" | "description" | "pageText" | "publicMark">;

/** Change one passage: its label, role, description, page text or public mark. */
export function patchPassage(doc: LyricsDoc, key: string, patch: Partial<PassageFields>): LyricsDoc {
  return { ...doc, passages: doc.passages.map((passage) => (passage.key === key ? { ...passage, ...patch } : passage)) };
}

/** Add a new passage with no label and no role yet. Returns its key. */
export function addPassage(doc: LyricsDoc, role: PassageRole = ""): { doc: LyricsDoc; key: string } {
  const seq = doc.seq + 1;
  const key = `pas-new${seq}`;
  const passage: PassageDraft = { key, id: null, rev: 0, label: "", role, description: "", removed: false, ...NEW_RECORD_PANEL_FIELDS };
  return { doc: { ...doc, passages: [...doc.passages, passage], seq }, key };
}

/** Delete a passage: a new one leaves the draft, a stored one is marked removed until the draft saves. */
export function removePassage(doc: LyricsDoc, key: string): LyricsDoc {
  return { ...doc, passages: doc.passages.flatMap((p) => (p.key !== key ? [p] : p.id === null ? [] : [{ ...p, removed: true }])) };
}

/** Bring back a stored passage deleted in the draft. */
export const restorePassage = (doc: LyricsDoc, key: string): LyricsDoc => ({ ...doc, passages: doc.passages.map((p) => (p.key === key ? { ...p, removed: false } : p)) });

/** The places of the draft that sit at a passage: each with its version and its number there (from 1). */
export function placesOfPassage(doc: LyricsDoc, key: string): Array<{ version: VersionDraft; number: number }> {
  return doc.versions.filter((v) => !v.removed).flatMap((version) => version.places.flatMap((place, i) => (place.passageKey === key ? [{ version, number: i + 1 }] : [])));
}

/** The rows that use a stored passage, each once, in show order: rule 32's list. */
export function rowsOfPassage(stored: StoredPassage | undefined): StoredPassage["uses"]["rows"] {
  const seen = new Set<number>();
  return (stored?.uses.rows ?? []).filter((row) => !seen.has(row.segmentId) && seen.add(row.segmentId));
}

/**
 * Why a passage cannot be deleted; null when it can. A row that uses it refuses it in the save's
 * own words (rule 32: `passageInUseHead`, then the rows). A place in the draft, a variant or a
 * credit holds it too: the page says so, and the curator takes it off them first.
 */
export function passageDeleteRefusal(doc: LyricsDoc, passage: PassageDraft, stored: readonly StoredPassage[]): string | null {
  const own = passage.id === null ? undefined : stored.find((s) => s.id === passage.id);
  const rows = rowsOfPassage(own);
  if (rows.length > 0) return passageInUseHead(passageRecordName(own!.label), rows.length);
  return passageInUseWords({ places: placesOfPassage(doc, passage.key).length, variants: variantsOfPassage(doc, passage.key).length, credits: own?.uses.credits ?? 0 });
}

/** The draft's variants whose passage lines hold a passage (HSA-371): they keep it from being deleted. */
export const variantsOfPassage = (doc: LyricsDoc, key: string): VariantDraft[] =>
  doc.variants.filter((variant) => !variant.removed && variant.passages.some((line) => line.passageKey === key));

/** The key of the version whose order labels the passages: the version shown by default. */
const standardOf = (doc: LyricsDoc): VersionDraft | undefined => doc.versions.find((v) => v.key === doc.displayKey && !v.removed);

/** What the labels follow: the roles of the passages and the order of the standard version. */
function labelBasis(doc: LyricsDoc): string {
  const roles = doc.passages.filter((p) => !p.removed).map((p) => `${p.key}:${p.role}`);
  return JSON.stringify([doc.displayKey, roles, standardOf(doc)?.places.map((p) => p.passageKey) ?? []]);
}

/**
 * The labels code proposes (`proposeLabels`), once the draft changes a role or the order of the
 * standard version; none while it changes neither, so opening the page proposes nothing.
 */
export function draftRelabels(base: LyricsDoc, work: LyricsDoc): Array<Relabel<string>> {
  if (labelBasis(base) === labelBasis(work)) return [];
  const passages = work.passages.filter((p) => !p.removed).map((p) => ({ key: p.key, label: p.label, role: p.role === "" ? null : p.role }));
  const places = (standardOf(work)?.places ?? []).flatMap((p) => (p.passageKey === null ? [] : [p.passageKey]));
  return proposeLabels(passages, places);
}

/** A passage's label as the save writes it: the proposed one, else the typed one. */
export function labelOf(passage: PassageDraft, relabels: ReadonlyArray<Relabel<string>>): string {
  return relabels.find((r) => r.key === passage.key)?.to ?? passage.label.trim();
}

/** A passage in words, for the page: its label, or "the new passage" while it has none. */
export const passageName = (passage: PassageDraft, relabels: ReadonlyArray<Relabel<string>> = []): string => labelOf(passage, relabels) || "the new passage";
