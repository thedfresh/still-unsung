import { aspectWords } from "@/lib/data/wording/citations";
import { evidenceWords } from "@/lib/data/wording/evidence";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import type { Change } from "@/lib/shows/draft";
import { diffLines } from "@/lib/shows/draft-words";
import type { Edit } from "@/lib/shows/edit-edits";

/**
 * Citing one fact in the show editor (HSA-230). A fact is a record and an aspect
 * (`src/lib/citations/aspects.ts`); a citation says a source, a recording or a contributor
 * supports it. The draft holds each record's citations in its record panel, and they save through
 * the shared save with the rest. Pure: no database, no React.
 */

/** What supports the fact: a source, a recording or a contributor, as the citation stores them. */
export interface CitedBy {
  sourceId: number | null;
  recordingId: number | null;
  contributorId: number | null;
  /** The support in words, for the mark's list and the review. */
  label: string;
}

/** A citation of the record in the draft. A new citation has no ID yet. */
export interface PanelCitation extends CitedBy {
  /** `cite-<id>` for a stored citation, `cite-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  /** The fact it supports; null for the whole record. */
  aspect: string | null;
  /** The page, the track, the time on the tape. */
  place: string;
  /** How weak or strong the support is. */
  note: string;
  removed: boolean;
}

/**
 * The facts a cite mark can name on each kind of record of the show editor, in the order the
 * editor shows them. The "Cite" item of a row's menu offers the row's list.
 */
export const CITED_FACTS = {
  show: ["SHOW_DATE", "SHOW_TIME", "SHOW_PLACE", "SHOW_STATUS", "SHOW_HUNTER_PERFORMED", "SHOW_BILLING", "SHOW_LINEUP"],
  set: ["SET_TYPE", "SET_BAND", "SET_INCOMPLETE_REASON"],
  segment: ["SEGMENT_IDENTIFICATION", "SEGMENT_VERSION", "SEGMENT_DELIVERED_BY", "SEGMENT_EXTENT", "SEGMENT_CUT_MARKS", "SEGMENT_PLAYED", "SEGMENT_JOIN", "SEGMENT_WORDS", "SEGMENT_VOCALS", "SHOW_LINEUP"],
} as const;

/** The fact in words: "the date", "who sang". */
export const factWords = (aspect: string | null): string => aspectWords(aspect) ?? "the whole record";

/** The citations of one fact that stay in the draft. */
export const citationsOf = (citations: readonly PanelCitation[], aspect: string | null): PanelCitation[] => citations.filter((c) => c.aspect === aspect && !c.removed);

/** One citation as a line of the mark's list: what supports it, where in it, and the note. */
export function citationLine(c: Pick<PanelCitation, "label" | "place" | "note">): string {
  const place = c.place.trim();
  const note = c.note.trim();
  return `${c.label}${place ? `, at ${place}` : ""}${note ? ` (${note})` : ""}`;
}

/** The support in words, as a changeset's evidence reads: `source "Title", contributor Name`. */
export function citedByLabel(by: { source?: string | null; sourceId: number | null; recordingId: number | null; contributor?: string | null; contributorId: number | null }): string {
  return evidenceWords({
    source: by.source ? { title: by.source } : null,
    sourceId: by.sourceId,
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
  if (!Number.isInteger(id) || id <= 0) return { error: "The draft's evidence has no ID yet. Enter it in the evidence at the bottom of the page." };
  const by = { sourceId: choice.type === "source" ? id : null, recordingId: choice.type === "recording" ? id : null, contributorId: choice.type === "contributor" ? id : null };
  return { by: { ...by, label: citedByLabel(by) }, place: choice.place.trim() };
}

/** Add a citation of one fact. `key` comes from the draft, so it is unique. */
export function addCitation(citations: PanelCitation[], key: string, aspect: string | null, by: CitedBy, place: string, note: string): PanelCitation[] {
  return [...citations, { key, id: null, rev: 0, aspect, ...by, place: place.trim(), note: note.trim(), removed: false }];
}

/** Remove a citation, or take the removal back. A new citation leaves the list; a stored one stays, marked, until the draft saves. */
export function removeCitation(citations: PanelCitation[], key: string, removed = true): PanelCitation[] {
  return citations.flatMap((c) => (c.key !== key ? [c] : c.id === null ? [] : [{ ...c, removed }]));
}

const orNull = (text: string) => (text.trim() === "" ? null : text.trim());

/** The stored columns of a new citation of the record, as the shared save names them. */
const citationFields = (entityId: number, c: PanelCitation) => ({
  entityId,
  aspect: c.aspect,
  ...(c.sourceId ? { sourceId: c.sourceId } : {}),
  ...(c.recordingId ? { recordingId: c.recordingId } : {}),
  ...(c.contributorId ? { contributorId: c.contributorId } : {}),
  place: orNull(c.place),
  note: orNull(c.note),
});

/**
 * The changes of one record's citations: a new one is a create, a removed stored one a delete.
 * A new citation that is removed again is no change, so the count is of real differences.
 * `where` names the record in the titles ("the show", "set 2").
 */
export function citationChanges(entityId: number, base: readonly PanelCitation[], work: readonly PanelCitation[], where: string): Change[] {
  const stored = new Map(base.map((c) => [c.key, c]));
  const out: Change[] = [];
  for (const c of work) {
    const title = `Citation of ${factWords(c.aspect)} of ${where}`;
    if (c.id === null) {
      if (c.removed) continue;
      const edit: Edit = { op: "create", type: "Citation", fields: citationFields(entityId, c) };
      const lines = diffLines([
        ["Supported by", null, c.label],
        ["Where in it", null, orNull(c.place)],
        ["Note", null, orNull(c.note)],
      ]);
      const error = c.sourceId || c.recordingId || c.contributorId ? {} : { error: "Pick a source, a recording or a contributor." };
      out.push({ key: c.key, kind: "new", title, lines, edits: [edit], needs: [], ...error });
    } else if (c.removed && stored.has(c.key)) {
      const lines = [{ field: "Supported by", before: citationLine(c), after: null }];
      out.push({ key: c.key, kind: "removed", title, lines, edits: [{ op: "delete", type: "Citation", id: c.id, rev: stored.get(c.key)!.rev }], needs: [] });
    }
  }
  return out;
}
