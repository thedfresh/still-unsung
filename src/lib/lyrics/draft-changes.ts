import { diffLines, pageRows, yesNo, type Change, type Edit } from "@/lib/changes/draft-change";
import { certaintyWords } from "@/lib/data/wording/dates";
import { partWords, versionOfWords, wordsFromWords } from "@/lib/data/wording/passages";
import { dateTextOf, parseDateText, spanColumns, type DateSpan } from "@/lib/partial-date";
import type { Choice } from "@/lib/records/edit-types";
import { changedFields, orNull } from "@/lib/records/edit-values";
import { panelValues } from "@/lib/records/panel-edits";
import { panelChanges } from "@/lib/records/record-panel";
import { newPeopleOf, newPersonChangeKey, newPersonEdit, newPersonRef, refNewPeople } from "@/lib/people/new-person";
import { newSourceChangeKey, newSourceEdit, newSourceRef, newSourcesOf } from "@/lib/sources/new-source";
import { NEW_VERSION_FIELDS, valueOf, versionName, type BasisDraft, type LyricsDoc, type VersionDraft, type VersionFields } from "./draft";
import { passageChanges, placeChanges } from "./draft-place-changes";
import { draftRelabels } from "./draft-places";
import { variantChanges } from "./draft-variant-changes";
import { variantName } from "./draft-variants";

/**
 * The changes of a lyric page's draft (HSA-369), in the order the edits must run: the new
 * versions and passages, the changed ones, the proposed labels and the places (HSA-370), the
 * "based on" entries, the version shown by default, the deleted versions and passages, then the
 * notes, mentions and citations of each version's, place's and passage's panel. Each change
 * has the edits of the shared save in the shape of the MCP tools; a new version is a `create`
 * with a `ref` (its key), and what points at it uses that `ref`. Pure: no database, no React.
 */

/** The key of the change of the work itself: the version shown by default and the "Lyrics groomed" mark. */
export const DISPLAY_CHANGE_KEY = "work";

/** What the review says when the version shown by default changes. */
export const ROWS_KEEP_THEIR_VERSION = "Rows keep their words version.";

/** The review's names of the work's own fields on the lyric page. */
export const SHOWN_BY_DEFAULT = "Shown by default";
export const LYRICS_GROOMED = "Lyrics groomed";

/** The words that name the values in the review: the lists the page reads. */
export interface LyricsLabels {
  evidenceKinds: Choice[];
  referenceKinds: Choice[];
}

const NO_DATE: DateSpan = { start: { year: null, month: null, day: null }, end: null };
/** The date box as a span: one the box cannot read counts as no date (its change shows a problem). */
const spanOf = (date: string): DateSpan => {
  const parsed = parseDateText(date);
  return parsed.ok ? parsed.span : NO_DATE;
};

/** The stored columns of a version's facts, as the shared save names them. */
function versionColumns(v: VersionFields): Record<string, unknown> {
  return {
    name: v.name.trim(),
    displayName: orNull(v.displayName),
    versionOf: v.versionOf,
    ...spanColumns(spanOf(v.date)),
    dateAsWritten: orNull(v.dateAsWritten),
    dateCertainty: v.dateCertainty,
    firstKnownFromId: v.firstKnownFrom?.kind === "person" ? v.firstKnownFrom.id : null,
    firstKnownFromBandId: v.firstKnownFrom?.kind === "band" ? v.firstKnownFrom.id : null,
    firstKnownFromCertainty: v.firstKnownFromCertainty,
    changedById: v.changedBy?.id ?? null,
    changedByCertainty: v.changedByCertainty,
    evidenceKindId: v.evidenceKindId,
    wordsFrom: v.wordsFrom === "" ? null : v.wordsFrom,
    wordsSourceId: v.wordsSource?.id ?? null,
    wordsPlace: orNull(v.wordsPlace),
    wordingReviewed: v.wordingReviewed,
    wordingPublic: v.wordingPublic,
    ...panelValues(v),
  };
}

/** The fields of a new version: its work, name and kind, and each fact that is not a new record's. */
export function newVersionFields(workId: number, v: VersionFields): Record<string, unknown> {
  const columns = versionColumns(v);
  return { workId, name: columns.name, versionOf: columns.versionOf, ...changedFields(columns, versionColumns(NEW_VERSION_FIELDS)) };
}

const sure = (value: string) => certaintyWords(value) ?? "confirmed";

/** The review rows of a version, in the order of its band. */
function versionRows(v: VersionFields, labels: LyricsLabels): Array<[string, string | null]> {
  const parsed = parseDateText(v.date);
  return [
    ["Name", orNull(v.name)],
    ["Name on the setlist", orNull(v.displayName)],
    ["Of the", versionOfWords(v.versionOf)],
    ["Date", orNull(parsed.ok ? dateTextOf(parsed.span) : v.date)],
    ["Date as written", orNull(v.dateAsWritten)],
    ["How sure of the date", sure(v.dateCertainty)],
    ["First known from", v.firstKnownFrom?.label ?? null],
    ["How sure it is first known from them", sure(v.firstKnownFromCertainty)],
    ["Changed by", v.changedBy?.label ?? null],
    ["How sure who changed it", sure(v.changedByCertainty)],
    ["Kind of evidence", v.evidenceKindId === null ? null : (labels.evidenceKinds.find((k) => k.id === v.evidenceKindId)?.label ?? `Kind ${v.evidenceKindId}`)],
    ["Words taken from", wordsFromWords(v.wordsFrom)],
    ["Book", v.wordsSource?.label ?? null],
    ["Page", orNull(v.wordsPlace)],
    ["Wording reviewed", yesNo(v.wordingReviewed)],
    ["Wording public", yesNo(v.wordingPublic)],
    ...pageRows(v),
  ];
}

/** The lines of a version's change: what differs, or for a new one each fact that is not a new version's. */
function versionLines(old: VersionFields | null, v: VersionFields | null, labels: LyricsLabels) {
  const now = v ? versionRows(v, labels) : null;
  if (old && now) {
    const was = versionRows(old, labels);
    return diffLines(was.map(([field, before], i) => [field, before, now[i][1]]));
  }
  if (old) return diffLines([["Name", orNull(old.name), null]]);
  const blank = versionRows(NEW_VERSION_FIELDS, labels);
  return diffLines(now!.map(([field, after], i) => [field, i < 3 ? null : blank[i][1], after]));
}

/** The problem that stops a version from saving, in words; null when none. */
function versionProblem(v: VersionDraft, old: VersionDraft | undefined): string | null {
  if (v.name.trim() === "") return "Give the version a name.";
  const parsed = parseDateText(v.date);
  // A date box left as stored is read as stored.
  if (!parsed.ok && v.date.trim() !== (old?.date ?? "").trim()) return `Date: ${parsed.error}`;
  if (v.wordsFrom === "BOOK" && v.wordsSource === null) return "Pick the book the words are taken from.";
  return null;
}

function versionChange(workId: number, old: VersionDraft | undefined, v: VersionDraft, labels: LyricsLabels): Change | null {
  const title = `Version: ${versionName(v)}`;
  const error = versionProblem(v, old);
  const problem = error ? { error } : {};
  if (v.id === null) {
    const edit: Edit = { op: "create", type: "Version", ref: v.key, fields: newVersionFields(workId, v) };
    return { key: v.key, kind: "new", title, lines: versionLines(null, v, labels), edits: [edit], needs: [], ...problem };
  }
  if (!old) return null;
  const fields = changedFields(versionColumns(v), versionColumns(old));
  // A date the box cannot read stores nothing yet, but its problem must show.
  if (Object.keys(fields).length === 0 && !error) return null;
  const edits: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Version", id: v.id, rev: old.rev, fields }];
  return { key: v.key, kind: "changed", title, lines: versionLines(old, v, labels), edits, needs: [], ...problem };
}

/** The changes of one version's "based on" entries. A deleted version's entries go with its delete. */
function basisChanges(base: LyricsDoc, work: LyricsDoc, v: VersionDraft): Change[] {
  const byKey = new Map(work.versions.map((version) => [version.key, version]));
  const stored = new Map((base.versions.find((old) => old.key === v.key)?.basedOn ?? []).map((b) => [b.key, b]));
  const out: Change[] = [];
  for (const basis of v.basedOn) {
    const target = byKey.get(basis.basedOnKey);
    if (!target) continue;
    const title = `${versionName(v)} is based on ${versionName(target)}`;
    if (basis.id === null) {
      if (basis.removed || target.removed) continue;
      const needs = [v, target].filter((version) => version.id === null).map((version) => version.key);
      const edit: Edit = { op: "create", type: "VersionBasis", fields: { versionId: valueOf(v), basedOnId: valueOf(target) } };
      out.push({ key: basis.key, kind: "new", title, lines: [{ field: "Based on", before: null, after: versionName(target) }], edits: [edit], needs });
    } else if (basis.removed && !target.removed && stored.has(basis.key)) {
      out.push(basisRemoval(basis, stored.get(basis.key)!, title, versionName(target)));
    }
  }
  return out;
}

const basisRemoval = (basis: BasisDraft, old: BasisDraft, title: string, name: string): Change => ({
  key: basis.key,
  kind: "removed",
  title,
  lines: [{ field: "Based on", before: name, after: null }],
  edits: [{ op: "delete", type: "VersionBasis", id: basis.id!, rev: old.rev }],
  needs: [],
});

/**
 * The change of the work itself: the version shown by default and the "Lyrics groomed" mark (item
 * 192), in one update, so the work's `rev` is checked once. Null when neither changed.
 */
function workChange(base: LyricsDoc, work: LyricsDoc): Change | null {
  const display = base.displayKey !== work.displayKey;
  const groomed = work.lyricsGroomed !== undefined && work.lyricsGroomed !== (base.lyricsGroomed ?? false);
  if (!display && !groomed) return null;
  const nameOf = (doc: LyricsDoc, key: string | null) => {
    const version = key === null ? undefined : doc.versions.find((v) => v.key === key);
    return version ? versionName(version) : null;
  };
  const shown = work.displayKey === null ? undefined : work.versions.find((v) => v.key === work.displayKey);
  const fields = { ...(display ? { displayVersionId: shown ? valueOf(shown) : null } : {}), ...(groomed ? { lyricsGroomed: work.lyricsGroomed } : {}) };
  const lines = [
    ...(display ? [{ field: SHOWN_BY_DEFAULT, before: nameOf(base, base.displayKey), after: nameOf(work, work.displayKey) }] : []),
    ...(groomed ? [{ field: LYRICS_GROOMED, before: yesNo(base.lyricsGroomed ?? false), after: yesNo(work.lyricsGroomed === true) }] : []),
  ];
  return {
    key: DISPLAY_CHANGE_KEY,
    kind: "changed",
    title: display ? SHOWN_BY_DEFAULT : LYRICS_GROOMED,
    lines,
    edits: [{ op: "update", type: "Work", id: work.workId, rev: work.workRev, fields }],
    needs: display && shown && shown.id === null ? [shown.key] : [],
  };
}

/** The delete of a stored version, with what hangs from it: its "based on" entries, notes and citations. */
function versionRemoval(base: LyricsDoc, old: VersionDraft): Change {
  // A version shown by default is cleared first, by the change of the default.
  const needs = base.displayKey === old.key ? [DISPLAY_CHANGE_KEY] : [];
  return {
    key: old.key,
    kind: "removed",
    title: `Version: ${versionName(old)}`,
    lines: [{ field: "Name", before: versionName(old), after: null }],
    edits: [{ op: "delete", type: "Version", id: old.id!, rev: old.rev, withParts: true }],
    needs,
  };
}

/**
 * Every person the draft names, in order: the citations' contributors (HSA-454), then the person
 * picks of the live versions and variants: first known from, changed by, origin (HSA-513). A
 * "+ New person" there gets a negative ID, and one typed name is one person across them all.
 */
export function lyricPeopleOf(doc: LyricsDoc): Array<{ id: number | null; label: string }> {
  const cited = Object.values(doc.panels)
    .flatMap((panel) => panel.citations)
    .filter((c) => !c.removed)
    .map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" }));
  const person = (known: { kind: string; id: number; label: string } | null) => (known?.kind === "person" ? known : null);
  const picks = [
    ...doc.versions.filter((v) => !v.removed).flatMap((v) => [person(v.firstKnownFrom), v.changedBy]),
    ...doc.variants.filter((v) => !v.removed).flatMap((v) => [person(v.firstKnownFrom), v.origin]),
  ];
  return [...cited, ...picks.flatMap((pick) => (pick ? [{ id: pick.id, label: pick.label }] : []))];
}

/**
 * The sources and people that citations and person picks name as new (HSA-454, HSA-513), one
 * change for each, first in the list. Only those a live change uses are made: a citation on a
 * deleted record makes none.
 */
function newCitedChanges(work: LyricsDoc, panels: readonly Change[]): Change[] {
  const used = JSON.stringify(panels.flatMap((change) => change.edits));
  const kept = Object.values(work.panels)
    .flatMap((panel) => panel.citations)
    .filter((c) => !c.removed);
  const sources = newSourcesOf(kept.map((c) => ({ id: c.sourceId, label: c.sourceTitle ?? "" }))).filter((s) => used.includes(`"${newSourceRef(s.id)}"`));
  const people = newPeopleOf(lyricPeopleOf(work)).filter((p) => used.includes(`"${newPersonRef(p.id)}"`));
  return [
    ...sources.map((source): Change => ({ key: newSourceChangeKey(source.id), kind: "new", title: `New source: ${source.label}`, lines: [{ field: "Title", before: null, after: source.label }], edits: [newSourceEdit(source)], needs: [] })),
    ...people.map((person): Change => ({ key: newPersonChangeKey(person.id), kind: "new", title: `New person: ${person.label}`, lines: [{ field: "Name", before: null, after: person.label }], edits: [newPersonEdit(person)], needs: [] })),
  ];
}

/**
 * Every change the draft makes, in the order the edits must run. An empty list means the working
 * copy equals the base. `labels` words the kinds of evidence and of mention.
 */
export function lyricsChanges(base: LyricsDoc, work: LyricsDoc, labels: LyricsLabels): Change[] {
  const baseOf = new Map(base.versions.map((v) => [v.key, v]));
  const kept = work.versions.filter((v) => !v.removed);
  // A new person picked on a version or a variant goes as the `ref` of the person's create (HSA-513).
  const versions = refNewPeople(kept.flatMap((v) => versionChange(work.workId, baseOf.get(v.key), v, labels) ?? []));
  const bases = kept.flatMap((v) => basisChanges(base, work, v));
  const display = workChange(base, work);
  const removals = work.versions.filter((v) => v.removed && baseOf.has(v.key)).map((v) => versionRemoval(base, baseOf.get(v.key)!));
  const relabels = draftRelabels(base, work);
  const passages = passageChanges(base, work, relabels);
  const places = placeChanges(base, work, relabels);
  const found = variantChanges(base, work, relabels);
  const variants = { ...found, variants: refNewPeople(found.variants) };
  const panelOf = (key: string, where: string) => (work.panels[key] ? panelChanges(base.panels[key], work.panels[key], where, labels.referenceKinds) : []);
  const panels = [
    ...kept.flatMap((v) => (v.id === null ? [] : panelOf(v.key, `version "${versionName(v)}"`))),
    ...kept.flatMap((v) => v.places.flatMap((place, i) => (place.id === null ? [] : panelOf(place.key, `${partWords(i + 1, null)} of ${versionName(v)}`)))),
    ...work.passages.flatMap((p) => (p.id === null || p.removed ? [] : panelOf(p.key, `passage "${p.label}"`))),
    ...work.variants.flatMap((v) => (v.id === null || v.removed ? [] : panelOf(v.key, `variant "${variantName(v)}"`))),
  ];
  return [
    ...newCitedChanges(work, [...panels, ...versions, ...variants.variants]),
    ...versions.filter((c) => c.kind === "new"),
    ...passages.passages.filter((c) => c.kind === "new"),
    ...variants.variants.filter((c) => c.kind === "new"),
    ...versions.filter((c) => c.kind !== "new"),
    ...passages.passages.filter((c) => c.kind !== "new"),
    ...(passages.labels ? [passages.labels] : []),
    ...places,
    ...bases,
    ...(display ? [display] : []),
    // HSA-371: a variant's move and other facts, its passage lines, then the deleted variants, before a passage they named goes.
    ...variants.variants.filter((c) => c.kind !== "new"),
    ...variants.lines,
    ...variants.removals,
    ...removals,
    ...passages.removals,
    ...panels,
  ];
}

/** The edits of the changes, in order. A change with a problem blocks the save: see `changeProblems`. */
export const lyricsEdits = (changes: readonly Change[]): Edit[] => changes.flatMap((change) => change.edits);

/** The problems that stop the draft from saving, each with its change's title. */
export const changeProblems = (changes: readonly Change[]): string[] => changes.flatMap((change) => (change.error ? [`${change.title}: ${change.error}`] : []));
