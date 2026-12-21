import { partialDateProblem } from "@/lib/dates/validity";
import { aspectWords, factOfRecord } from "@/lib/data/wording/citations";
import { evidenceWords } from "@/lib/data/wording/evidence";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import { diffLines, type Change, type Edit } from "@/lib/changes/draft-change";
import { changedFields, citationColumns, citationFields, citationUpdateFields, orNull } from "@/lib/records/edit-values";
import { isNewPerson, newPersonChangeKey } from "@/lib/people/new-person";
import { isNewSource, newSourceChangeKey, newSourcesOf, type SourcePick } from "@/lib/sources/new-source";

/**
 * Citing one fact in the show editor (HSA-230), or the whole record (HSA-355). A fact is a record
 * and an aspect (`src/lib/citations/aspects.ts`); a citation says a source, a recording or a
 * contributor supports it. The draft holds each record's citations in its record panel, and they
 * save through the shared save with the rest. Pure: no database, no React.
 */

/** What supports the fact: a source, a recording or a contributor, as the citation stores them. */
export interface CitedBy {
  sourceId: number | null;
  recordingId: number | null;
  contributorId: number | null;
  /** The source that led to the cited source (item 201): only with a source, never that source. */
  viaSourceId?: number | null;
  /** The support in words, for the mark's list and the review. */
  label: string;
  /** The source's title and the contributor's name, when known: the cite form's pickers show them. */
  sourceTitle?: string | null;
  contributorName?: string | null;
  viaSourceTitle?: string | null;
}

/** What the cite form sets on a citation: its support, place, date, excerpt and strength. */
export interface CitationValues {
  by: CitedBy;
  /** The page, the track, the time on the tape. */
  place: string;
  /** The date it was cited (for "I listened", the date of listening): `YYYY-MM-DD`, or empty. */
  citedOn: string;
  /** PRIVATE: a short excerpt, the sentence as written. Never on a public page. */
  excerpt: string;
  /** How weak or strong the support is. */
  note: string;
}

/** A citation of the record in the draft. A new citation has no ID yet. */
export interface PanelCitation extends CitedBy {
  /** `cite-<id>` for a stored citation, `cite-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  /** The fact it supports; null for the whole record. */
  aspect: string | null;
  place: string;
  citedOn: string;
  excerpt: string;
  note: string;
  removed: boolean;
}

/**
 * The facts the cite form can name on each kind of record of the show editor, in the order the
 * editor shows them. The first, null, is the whole record: the "Cite the whole …" item of a
 * row's, a set's and the show's ⋯ menu opens on it, with the record's other facts to choose from.
 */
export const CITED_FACTS = {
  show: [null, "SHOW_DATE", "SHOW_TIME", "SHOW_PLACE", "SHOW_STATUS", "SHOW_HUNTER_PERFORMED", "SHOW_BILLING", "SHOW_SETLIST", "SHOW_LINEUP"],
  set: [null, "SET_TYPE", "SET_BAND", "SET_INCOMPLETE_REASON", "SHOW_LINEUP"],
  segment: [null, "SEGMENT_IDENTIFICATION", "SEGMENT_VERSION", "SEGMENT_DELIVERED_BY", "SEGMENT_EXTENT", "SEGMENT_CUT_MARKS", "SEGMENT_PLAYED", "SEGMENT_JOIN", "SEGMENT_WORDS", "SEGMENT_VOCALS", "SHOW_LINEUP"],
  /** A version of a work's words or tune, on its lyric page (HSA-369). */
  version: [null, "VERSION_WORDING", "VERSION_FIRST_KNOWN_FROM", "VERSION_CHANGED_BY"],
  /** A variant of a words version, on the lyric page (HSA-371). */
  variant: [null, "VARIANT_FIRST_KNOWN_FROM", "VARIANT_ORIGIN"],
  /** A rendition of a show row (HSA-372): first known from and its origin. */
  rendition: [null, "RENDITION_FIRST_KNOWN_FROM", "RENDITION_ORIGIN"],
} as const;

/** The fact in words: "the date", "who sang", "the whole record". */
export const factWords = (aspect: string | null): string => aspectWords(aspect) ?? "the whole record";

/** The fact of a named record in words: "the date of the show", "the band of set 1", "the whole of set 2". The wording module decides. */
export const factOf = (aspect: string | null, name: string): string => factOfRecord(aspect, name);

/** The citations of one fact that stay in the draft. */
export const citationsOf = (citations: readonly PanelCitation[], aspect: string | null): PanelCitation[] => citations.filter((c) => c.aspect === aspect && !c.removed);

/** How many citations of a record stay in the draft, on every fact: the count on a setlist row's line. */
export const citationCount = (citations: readonly PanelCitation[] | undefined): number => (citations ?? []).filter((c) => !c.removed).length;

/** One citation as a line of the mark's list: what supports it, where in it, and the note. */
export function citationLine(c: Pick<PanelCitation, "label" | "place" | "note">): string {
  const place = c.place.trim();
  const note = c.note.trim();
  return `${c.label}${place ? `, at ${place}` : ""}${note ? ` (${note})` : ""}`;
}

/** The rest of a citation in the cite form, one line each: the date it was cited, its strength and its private excerpt. */
export function citationDetails(c: Pick<PanelCitation, "citedOn" | "note" | "excerpt">): string[] {
  return [
    ...(c.citedOn.trim() ? [`Cited on ${c.citedOn.trim()}`] : []),
    ...(c.note.trim() ? [`How strong: ${c.note.trim()}`] : []),
    ...(c.excerpt.trim() ? [`Excerpt (private): "${c.excerpt.trim()}"`] : []),
  ];
}

/** The support in words, as a changeset's evidence reads: `source "Title", via source "Site", contributor Name`. */
export function citedByLabel(by: {
  source?: string | null;
  sourceId: number | null;
  via?: string | null;
  viaSourceId?: number | null;
  recordingId: number | null;
  contributor?: string | null;
  contributorId: number | null;
}): string {
  return evidenceWords({
    source: by.source ? { title: by.source } : null,
    sourceId: by.sourceId,
    viaSource: by.via ? { title: by.via } : null,
    viaSourceId: by.viaSourceId ?? null,
    recordingId: by.recordingId,
    contributor: by.contributor ? { name: by.contributor } : null,
    contributorId: by.contributorId,
    place: null,
  });
}

/**
 * The draft's evidence as the support of a citation, with its place, or the reason it cannot be.
 * "My own knowledge" names no source, so a citation cannot use it. `label` is the evidence in words,
 * when the page has it (a recent choice).
 */
export function citedByOfEvidence(choice: EvidenceChoice, label: string | null): { by: CitedBy; place: string } | { error: string } {
  const own = { error: "The draft's evidence is your own knowledge. A citation needs a source, a recording or a contributor." };
  if (choice.kind === "own") return own;
  if (choice.kind === "recent") {
    const e = choice.evidence;
    if (!e.sourceId && !e.recordingId && !e.contributorId) return own;
    const by = { sourceId: e.sourceId ?? null, recordingId: e.recordingId ?? null, contributorId: e.contributorId ?? null };
    return { by: { ...by, label: label ?? citedByLabel(by) }, place: e.place ?? "" };
  }
  const id = Number(choice.id.trim());
  if (!Number.isInteger(id) || id <= 0) return { error: "The draft's evidence names no record yet. Pick it in the evidence at the bottom of the page." };
  const by = { sourceId: choice.type === "source" ? id : null, recordingId: choice.type === "recording" ? id : null, contributorId: choice.type === "contributor" ? id : null };
  // The picker knows the name of what it picked: the citation shows it, not the ID.
  const sourceTitle = choice.type === "source" ? (choice.label ?? null) : null;
  const contributorName = choice.type === "contributor" ? (choice.label ?? null) : null;
  const names = { ...(sourceTitle ? { sourceTitle } : {}), ...(contributorName ? { contributorName } : {}) };
  return { by: { ...by, label: citedByLabel({ ...by, source: sourceTitle, contributor: contributorName }), ...names }, place: choice.place.trim() };
}

/**
 * The sources the user cited last, newest first, each once, by title: the cite form offers them
 * before a search. `recent` is the user's recent evidence, newest first.
 */
export function lastUsedSources(recent: readonly { evidence: { sourceId?: number }; names?: { source: string | null } }[], limit = 3): Array<{ id: number; label: string }> {
  const out: Array<{ id: number; label: string }> = [];
  for (const r of recent) {
    const id = r.evidence.sourceId;
    const title = r.names?.source;
    if (!id || !title || out.some((s) => s.id === id)) continue;
    out.push({ id, label: title });
    if (out.length === limit) break;
  }
  return out;
}

/** Why the date a citation was cited cannot be stored, or null: empty, or a real day as `YYYY-MM-DD`. The date validity module decides. */
export function citedOnProblem(text: string): string | null {
  const value = text.trim();
  if (value === "") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "Enter the date it was cited as a full date, for example 2026-12-04, or leave it empty.";
  return partialDateProblem({ year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) });
}

/** A citation's values, trimmed, as the panel keeps them. */
const kept = ({ by, place, citedOn, excerpt, note }: CitationValues) => ({ ...by, place: place.trim(), citedOn: citedOn.trim(), excerpt: excerpt.trim(), note: note.trim() });

/**
 * The IDs a cite form saves for the support the curator picked. A stored citation can name a
 * source and a recording both: the recording stays while the form is on "source" and the source is
 * the one it started with, so an edit of another value never drops it.
 */
export function supportIds(kind: "source" | "recording" | "contributor", start: CitedBy, picked: { sourceId: number | null; recordingId: number | null; contributorId: number | null; viaSourceId?: number | null }) {
  const keptRecording = kind === "source" && picked.sourceId !== null && picked.sourceId === start.sourceId ? start.recordingId : null;
  return {
    sourceId: kind === "source" ? picked.sourceId : null,
    recordingId: kind === "recording" ? picked.recordingId : keptRecording,
    contributorId: picked.contributorId,
    // A via source goes only with a source (item 201).
    viaSourceId: kind === "source" ? (picked.viaSourceId ?? null) : null,
  };
}

/** The values of a citation, to fill the form that edits it. */
export const valuesOf = (c: PanelCitation): CitationValues => ({
  by: {
    sourceId: c.sourceId,
    recordingId: c.recordingId,
    contributorId: c.contributorId,
    viaSourceId: c.viaSourceId ?? null,
    label: c.label,
    sourceTitle: c.sourceTitle,
    contributorName: c.contributorName,
    viaSourceTitle: c.viaSourceTitle ?? null,
  },
  place: c.place,
  citedOn: c.citedOn,
  excerpt: c.excerpt,
  note: c.note,
});

/** Add a citation of one fact, or of the whole record (aspect null). `key` comes from the draft, so it is unique. */
export function addCitation(citations: PanelCitation[], key: string, aspect: string | null, values: CitationValues): PanelCitation[] {
  return [...citations, { key, id: null, rev: 0, aspect, ...kept(values), removed: false }];
}

/** Change a citation's support, place, date, excerpt and strength. Its fact stays. */
export function editCitation(citations: PanelCitation[], key: string, values: CitationValues): PanelCitation[] {
  return citations.map((c) => (c.key === key ? { ...c, ...kept(values) } : c));
}

/** Remove a citation, or take the removal back. A new citation leaves the list; a stored one stays, marked, until the draft saves. */
export function removeCitation(citations: PanelCitation[], key: string, removed = true): PanelCitation[] {
  return citations.flatMap((c) => (c.key !== key ? [c] : c.id === null ? [] : [{ ...c, removed }]));
}

/** The lines of the review for a citation: each value that differs. */
function citationLines(old: PanelCitation | null, c: PanelCitation | null) {
  const value = (x: PanelCitation | null, read: (x: PanelCitation) => string) => (x ? orNull(read(x)) : null);
  return diffLines([
    ["Supported by", value(old, (x) => x.label), value(c, (x) => x.label)],
    ["Where in it", value(old, (x) => x.place), value(c, (x) => x.place)],
    ["Cited on", value(old, (x) => x.citedOn), value(c, (x) => x.citedOn)],
    ["Excerpt (private)", value(old, (x) => x.excerpt), value(c, (x) => x.excerpt)],
    ["How strong", value(old, (x) => x.note), value(c, (x) => x.note)],
  ]);
}

/** What stops a citation from saving, or nothing. */
function citationProblem(c: PanelCitation): { error?: string } {
  if (!c.sourceId && !c.recordingId && !c.contributorId) return { error: "Pick a source, a recording or a contributor." };
  if (c.viaSourceId && !c.sourceId) return { error: "Found via: a via source needs a source." };
  if (c.viaSourceId && c.viaSourceId === c.sourceId) return { error: "Found via: pick another source than the one cited." };
  const date = citedOnProblem(c.citedOn);
  return date ? { error: `Cited on: ${date}` } : {};
}

/** The new sources that live citations name, as their source or as their via source (item 201), each once. */
export const newSourcesCited = (citations: ReadonlyArray<Pick<PanelCitation, "removed" | "sourceId" | "sourceTitle" | "viaSourceId" | "viaSourceTitle">>): SourcePick[] =>
  newSourcesOf(
    citations
      .filter((c) => !c.removed)
      .flatMap((c) => [
        { id: c.sourceId, label: c.sourceTitle ?? "" },
        { id: c.viaSourceId, label: c.viaSourceTitle ?? "" },
      ]),
  );

/** The changes that make the new source and the new person a citation names (HSA-407): it needs them saved first. */
const needsOf = (c: PanelCitation): string[] => [
  ...(isNewSource(c.sourceId) ? [newSourceChangeKey(c.sourceId)] : []),
  ...(c.viaSourceId && isNewSource(c.viaSourceId) ? [newSourceChangeKey(c.viaSourceId)] : []),
  ...(isNewPerson(c.contributorId) ? [newPersonChangeKey(c.contributorId)] : []),
];

/**
 * The changes of one record's citations: a new one is a create, a changed stored one an update
 * of the columns that differ, a removed stored one a delete. A new citation that is removed again
 * is no change, so the count is of real differences. `where` names the record in the titles
 * ("the show", "set 2").
 */
export function citationChanges(entityId: number, base: readonly PanelCitation[], work: readonly PanelCitation[], where: string): Change[] {
  const stored = new Map(base.map((c) => [c.key, c]));
  const out: Change[] = [];
  for (const c of work) {
    const title = `Citation of ${factOf(c.aspect, where)}`;
    const old = stored.get(c.key);
    if (c.id === null) {
      if (c.removed) continue;
      const edit: Edit = { op: "create", type: "Citation", fields: citationFields(entityId, c) };
      out.push({ key: c.key, kind: "new", title, lines: citationLines(null, c), edits: [edit], needs: needsOf(c), ...citationProblem(c) });
    } else if (!old) {
      continue;
    } else if (c.removed) {
      const lines = [{ field: "Supported by", before: citationLine(old), after: null }];
      out.push({ key: c.key, kind: "removed", title, lines, edits: [{ op: "delete", type: "Citation", id: c.id, rev: old.rev }], needs: [] });
    } else {
      const fields = changedFields(citationColumns(c), citationColumns(old));
      if (Object.keys(fields).length === 0) continue;
      const edit: Edit = { op: "update", type: "Citation", id: c.id, rev: old.rev, fields: citationUpdateFields(fields) };
      out.push({ key: c.key, kind: "changed", title, lines: citationLines(old, c), edits: [edit], needs: needsOf(c), ...citationProblem(c) });
    }
  }
  return out;
}
