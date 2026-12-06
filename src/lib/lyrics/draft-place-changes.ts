import { diffLines, pageRows, yesNo, type Change, type Edit } from "@/lib/changes/draft-change";
import { labelClashWords, PASSAGE_ROLE_OPTIONS, relabelWords } from "@/lib/data/wording/passages";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { changedFields, orNull } from "@/lib/records/edit-values";
import { panelValues } from "@/lib/records/panel-edits";
import { valueOf, versionName, type LyricsDoc, type PassageDraft, type PlaceDraft, type VersionDraft } from "./draft";
import { labelOf, passageName, placesOfPassage } from "./draft-places";
import { labelClash, type Relabel } from "./labels";

/**
 * The changes of a lyric page's places and passages (HSA-370), for the shared save. A new place or
 * passage is a `create` with its key as `ref`; a removed one is a delete with its parts (its notes
 * and citations). The labels that code proposes after a change of role or order are one change,
 * "Labels: …", listed in the review before anything is renamed. Pure: no database, no React.
 */

/** The key of the change that renames passages to the proposed labels. */
export const LABELS_CHANGE_KEY = "labels";

/**
 * The position each place of a version stores. A place's position is unique in its version and the
 * save writes one record at a time, so a number never moves onto a number another place still holds:
 * while the stored places keep their order and new places come after them, the stored places keep
 * their numbers and the new ones follow the highest. Any other order numbers every place above the
 * highest stored number. The page shows each place's index, never the stored number.
 */
export function placePositions(basePlaces: readonly PlaceDraft[], places: readonly PlaceDraft[]): Map<string, number> {
  const top = Math.max(0, ...basePlaces.map((place) => place.position));
  const stored = places.filter((place) => place.id !== null);
  const inOrder = stored.every((place, i) => i === 0 || stored[i - 1].position < place.position);
  const lastStored = places.findLastIndex((place) => place.id !== null);
  const newFirst = places.slice(0, Math.max(lastStored, 0)).some((place) => place.id === null);
  const out = new Map<string, number>();
  if (inOrder && !newFirst) {
    let next = top;
    for (const place of places) out.set(place.key, place.id !== null ? place.position : ++next);
  } else {
    places.forEach((place, i) => out.set(place.key, top + i + 1));
  }
  return out;
}

/** The words of a place or a variant's passage, cut to their first line for the review. */
export const wordsLine =(wording: string): string | null => {
  const lines = wording.trim().split("\n");
  return lines[0] === "" ? null : lines.length > 1 ? `${lines[0]} …` : lines[0];
};

function placeColumns(place: PlaceDraft, position: number, passageId: number | { ref: string } | null): Record<string, unknown> {
  return { position, passageId, wording: orNull(place.wording), startsStanza: place.startsStanza, ...panelValues(place) };
}

const NEW_PLACE_PANEL = panelValues(NEW_RECORD_PANEL_FIELDS);

/** The review rows of a place. */
function placeRows(place: PlaceDraft, number: number, passage: string | null): Array<[string, string | null]> {
  return [["Place", String(number)], ["Passage", passage], ["Words", wordsLine(place.wording)], ["Starts a printed stanza", yesNo(place.startsStanza)], ...pageRows(place)];
}

/** The changes of one version's places: new, changed and removed. A removed version's places go with its delete. */
function versionPlaceChanges(base: LyricsDoc, work: LyricsDoc, version: VersionDraft, relabels: ReadonlyArray<Relabel<string>>): Change[] {
  const basePlaces = base.versions.find((v) => v.key === version.key)?.places ?? [];
  const baseOf = new Map(basePlaces.map((place, i) => [place.key, { place, number: i + 1 }]));
  const positions = placePositions(basePlaces, version.places);
  const passageOf = (doc: LyricsDoc, key: string | null) => doc.passages.find((p) => p.key === key);
  const where = `of ${versionName(version)}`;
  const out: Change[] = [];
  version.places.forEach((place, i) => {
    const number = i + 1;
    const passage = passageOf(work, place.passageKey);
    const label = passage ? passageName(passage, relabels) : null;
    const error = passage === undefined || passage.removed ? { error: "Pick the passage sung at this place." } : {};
    const passageValue = passage ? valueOf(passage) : null;
    const columns = placeColumns(place, positions.get(place.key)!, passageValue);
    const old = baseOf.get(place.key);
    if (place.id === null) {
      const fields = { versionId: valueOf(version), ...changedFields(columns, { startsStanza: true, ...NEW_PLACE_PANEL }) };
      const needs = [version, ...(passage ? [passage] : [])].filter((r) => r.id === null).map((r) => r.key);
      const lines = diffLines(placeRows(place, number, label).map(([field, after], j) => [field, j < 3 ? null : placeRows({ ...place, ...NEW_RECORD_PANEL_FIELDS, startsStanza: true, wording: "" }, number, null)[j][1], after]));
      out.push({ key: place.key, kind: "new", title: `Place ${number} ${where}`, lines, edits: [{ op: "create", type: "VersionPassage", ref: place.key, fields }], needs, ...error });
      return;
    }
    if (!old) return;
    const oldPassage = passageOf(base, old.place.passageKey);
    const fields = changedFields(columns, placeColumns(old.place, old.place.position, oldPassage ? valueOf(oldPassage) : null));
    if (Object.keys(fields).length === 0 && !("error" in error)) return;
    const was = placeRows(old.place, old.number, oldPassage ? labelOf(oldPassage, []) : null);
    const now = placeRows(place, number, label);
    const edits: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "VersionPassage", id: place.id, rev: old.place.rev, fields }];
    const needs = passage && passage.id === null ? [passage.key] : [];
    out.push({ key: place.key, kind: "changed", title: `Place ${number} ${where}`, lines: diffLines(was.map(([field, before], j) => [field, before, now[j][1]])), edits, needs, ...error });
  });
  const kept = new Set(version.places.map((place) => place.key));
  for (const [key, { place, number }] of baseOf) {
    if (kept.has(key)) continue;
    const passage = passageOf(base, place.passageKey);
    out.push({
      key,
      kind: "removed",
      title: `Place ${number} ${where}`,
      lines: [{ field: "Passage", before: passage ? labelOf(passage, []) : null, after: null }],
      edits: [{ op: "delete", type: "VersionPassage", id: place.id!, rev: place.rev, withParts: true }],
      needs: [],
    });
  }
  return out;
}

/** Every change of the places of the versions that stay. */
export function placeChanges(base: LyricsDoc, work: LyricsDoc, relabels: ReadonlyArray<Relabel<string>>): Change[] {
  return work.versions.filter((v) => !v.removed).flatMap((version) => versionPlaceChanges(base, work, version, relabels));
}

/** A role in words, as the page's radios name it; null when not set. */
const roleText = (role: PassageDraft["role"]): string | null => (role === "" ? null : (PASSAGE_ROLE_OPTIONS.find(([value]) => value === role)?.[1] ?? null));

function passageColumns(passage: PassageDraft, label: string): Record<string, unknown> {
  return { label, role: passage.role === "" ? null : passage.role, description: orNull(passage.description), ...panelValues(passage) };
}

function passageRows(passage: PassageDraft, label: string): Array<[string, string | null]> {
  return [["Label", label === "" ? null : label], ["Role", roleText(passage.role)], ["Description", orNull(passage.description)], ...pageRows(passage)];
}

/**
 * The changes of the work's passages, and the one change of the proposed labels. A stored passage
 * whose only change is its proposed label is renamed by the labels change; any other change of a
 * passage carries its label too, so each passage has one update.
 */
export function passageChanges(base: LyricsDoc, work: LyricsDoc, relabels: ReadonlyArray<Relabel<string>>): { passages: Change[]; labels: Change | null; removals: Change[] } {
  const baseOf = new Map(base.passages.map((p) => [p.key, p]));
  const passages: Change[] = [];
  // A proposed label that another kept passage still holds (one not placed in the standard version keeps its label) is refused.
  // The error rides on the Labels change, or on the create of a new passage whose own label clashes.
  const clash = labelClash(relabels, work.passages.filter((p) => !p.removed).map((p) => ({ key: p.key, label: labelOf(p, relabels) })));
  const clashError = clash === null ? {} : { error: labelClashWords(clash.to) };
  const labelEdits: Edit[] = [];
  for (const passage of work.passages.filter((p) => !p.removed)) {
    const label = labelOf(passage, relabels);
    const title = `Passage: ${passageName(passage, relabels)}`;
    const error = label === "" ? { error: "Give the passage a label, or a role that gives it one." } : {};
    if (passage.id === null) {
      const createError = clash?.key === passage.key ? clashError : error;
      const fields = { workId: work.workId, label, ...changedFields(passageColumns(passage, label), { role: null, description: null, label, ...panelValues(NEW_RECORD_PANEL_FIELDS) }) };
      const blank = passageRows({ ...passage, role: "", description: "", ...NEW_RECORD_PANEL_FIELDS }, "");
      const lines = diffLines(passageRows(passage, label).map(([field, after], j) => [field, j === 0 ? null : blank[j][1], after]));
      passages.push({ key: passage.key, kind: "new", title, lines, edits: [{ op: "create", type: "Passage", ref: passage.key, fields }], needs: [], ...createError });
      continue;
    }
    const old = baseOf.get(passage.key);
    if (!old) continue;
    const fields = changedFields(passageColumns(passage, label), passageColumns(old, old.label));
    const names = Object.keys(fields);
    if (names.length === 0 && !("error" in error)) continue;
    if (names.length === 1 && names[0] === "label" && relabels.some((r) => r.key === passage.key)) {
      labelEdits.push({ op: "update", type: "Passage", id: passage.id, rev: old.rev, fields });
      continue;
    }
    const was = passageRows(old, old.label);
    const now = passageRows(passage, label);
    const edits: Edit[] = names.length === 0 ? [] : [{ op: "update", type: "Passage", id: passage.id, rev: old.rev, fields }];
    passages.push({ key: passage.key, kind: "changed", title, lines: diffLines(was.map(([field, before], j) => [field, before, now[j][1]])), edits, needs: [], ...error });
  }
  // A new passage's label is in its own change: the labels change lists the renames of stored passages.
  // `from` is the stored label, and a rename that changes nothing is left out, so the line matches the saved edits.
  const renames = relabels.flatMap((r) => {
    const old = baseOf.get(r.key);
    return old && old.label.trim() !== r.to ? [{ ...r, from: old.label.trim() }] : [];
  });
  const labels: Change | null =
    renames.length === 0 ? null : { key: LABELS_CHANGE_KEY, kind: "changed", title: `Labels: ${relabelWords(renames)}`, lines: [], edits: labelEdits, needs: [], ...(clash !== null && baseOf.has(clash.key) ? clashError : {}) };
  const removals = work.passages
    .filter((p) => p.removed && baseOf.has(p.key))
    .map((p): Change => {
      const old = baseOf.get(p.key)!;
      const placed = placesOfPassage(work, p.key).length > 0 ? { error: "It is still sung at a place. Remove it from its places first." } : {};
      return { key: p.key, kind: "removed", title: `Passage: ${old.label}`, lines: [{ field: "Label", before: old.label, after: null }], edits: [{ op: "delete", type: "Passage", id: p.id!, rev: old.rev, withParts: true }], needs: [], ...placed };
    });
  return { passages, labels, removals };
}
