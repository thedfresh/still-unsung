/**
 * The Sources view of a show (`?view=sources`, HSA-260): where each claim comes from. Pure
 * functions: no database, no React. The rules (the view-level grid, column "Sources"):
 *
 * - Every claim with a citation gets a footnote: the date, the place by the name the show used
 *   (item 81), the status, the billing, each bill row, the setlist, the lineup, and each segment
 *   that has a citation of its own. Footnotes are numbered in reading order.
 * - A claim that is not confirmed says so, and says who judged it: its citations, or "no source
 *   is recorded" when it has none.
 * - A fixed suite segment that lists no parts shows the suite's parts, "inherited, not checked"
 *   (item 35). Variants and renditions show where they were first known from.
 * - Stage talk names who transcribed it; an interview names its source.
 * - Each recording names its taper and the claims it supports.
 * - The full source list replaces the one-line sources summary of the Show view.
 *
 * Nothing is ever called "verified" (item 29). A citation's excerpt is private and is never in
 * the input, so it cannot reach the page.
 */
import type { PublicCitation, PublicCitationKind, PublicSegment, PublicSegmentSources, PublicShow, PublicShowSources } from "@/lib/data/public/show-types";
import type { DetailLine, DetailsRow, DetailsSet } from "@/lib/shows/details";
import { titleOf } from "@/lib/shows/setlist";
import { isTalk } from "@/lib/data/setlist/numbers";
import { aspectWords, certaintyLine, publicCertaintyNote, citedLine, recordingHeading } from "@/lib/data/wording";
import type { ClaimLine } from "@/lib/shows/sources-claims";
import { billClaims, claimNote, lineupCertainty, showClaims } from "@/lib/shows/sources-claims";
import { Notes, byEntity, notesOf, type SourceListEntry, type SourceNote } from "@/lib/shows/sources-notes";
import { sourcesLine } from "@/lib/shows/sources-line";

export type { ClaimLine } from "@/lib/shows/sources-claims";
export type { SourceListEntry, SourceNote } from "@/lib/shows/sources-notes";


/** What the Sources view adds to one segment's row. */
export interface SegmentSourceMarks {
  notes: number[];
  lines: DetailLine[];
}

export interface RecordingSources {
  id: number;
  taper: string | null;
  /** The claims the recording is cited for, each with its footnote. */
  supports: { claim: string; note: number }[];
  notes: number[];
}


export interface ShowSourcesView {
  /** The kinds of evidence, as the Show view's sources line names them. */
  evidence: string[];
  /** The show's claims in reading order, one row per bill entry among them. */
  claims: ClaimLine[];
  segments: Map<number, SegmentSourceMarks>;
  recordings: RecordingSources[];
  notes: SourceNote[];
  sources: SourceListEntry[];
}



function firstKnownLine(sources: PublicSegmentSources): DetailLine[] {
  const items = sources.firstKnown.flatMap((f) => {
    const parts = [f.from ? `first known from ${f.from}` : null, f.origin ? `origin: ${f.origin}${publicCertaintyNote(f.originCertainty)}` : null].filter(Boolean);
    return parts.length > 0 ? [`${f.label}: ${parts.join("; ")}`] : [];
  });
  return items.length > 0 ? [{ label: "First known from", items }] : [];
}


function segmentMarks(segment: PublicSegment, input: SourcesInput, notes: Notes): SegmentSourceMarks {
  const { cited } = input;
  const sources = input.sources.segments.get(segment.id);
  const own = cited.get(segment.id) ?? [];
  const firstKnown = sources?.firstKnown ?? [];
  const extraCitations = [
    ...firstKnown.flatMap((f) => (cited.get(f.id) ?? []).map((c) => ({ line: citedLine(c, `${f.label}, ${aspectWords(c.aspect) ?? "the change"}`), citation: c }))),
    ...segment.lineup.flatMap((line) => (cited.get(line.id) ?? []).map((c) => ({ line: citedLine(c, `${line.name}, ${line.role}`), citation: c }))),
    // A singer entry's citation, by name (HSA-352).
    ...segment.vocals.flatMap((vocal) => (cited.get(vocal.id) ?? []).map((c) => ({ line: citedLine(c, `${vocal.name ?? "a singer"}, ${vocal.role.toLowerCase()} vocal`), citation: c }))),
    ...(isTalk(segment) && segment.workId !== null
      ? (cited.get(segment.workId) ?? []).map((c) => ({ line: citedLine(c, `the interview${c.aspect ? `, ${aspectWords(c.aspect)}` : ""}`), citation: c }))
      : []),
  ];
  const hasCitations = own.length > 0 || extraCitations.length > 0;
  const lines = [
    certaintyLine("which song it is", segment.workCertainty, hasCitations),
    certaintyLine("that it was played", segment.playedCertainty, hasCitations),
    segment.deliveredBy ? certaintyLine(`who performed it (${segment.deliveredBy})`, segment.deliveredByCertainty, hasCitations) : null,
    segment.tuneFrom ? certaintyLine("the tune", segment.tuneFrom.certainty, hasCitations) : null,
    ...segment.lineup.map((line) => lineupCertainty(line, hasCitations)),
    sources?.transcribedBy ? `Words transcribed by ${sources.transcribedBy}.` : null,
    ...own.map((c) => citedLine(c, aspectWords(c.aspect))),
    ...extraCitations.map((e) => e.line),
  ];
  const claim = isTalk(segment) && segment.workTitle === null ? "Stage talk" : titleOf(segment);
  const n = notes.add(claim, lines, [
    ...own,
    ...extraCitations.map((e) => e.citation),
  ]);
  const detailLines: DetailLine[] = [];
  if (sources?.inheritedParts) detailLines.push({ label: "Parts (inherited from the suite, not checked)", items: sources.inheritedParts });
  if (sources) detailLines.push(...firstKnownLine(sources));
  return { notes: notesOf(n), lines: detailLines };
}

export interface SourcesInput {
  show: PublicShow;
  sources: PublicShowSources;
  cited: Map<number, PublicCitation[]>;
}

/** The Sources view of a show: its claims, footnotes, recordings and source list. `kinds` gives the claims card its evidence line (`getPublicShowEvidence`). */
export function buildShowSources(show: PublicShow, sources: PublicShowSources, kinds: PublicCitationKind[] = []): ShowSourcesView {
  const notes = new Notes();
  const cited = byEntity(sources.citations);
  const input: SourcesInput = { show, sources, cited };
  const own = showClaims(show, cited);
  // The bill follows the place, as in the header.
  const claims = [...own.slice(0, 3), ...billClaims(show, cited), ...own.slice(3)].map((claim) => claimNote(notes, claim, cited));

  const segments = new Map<number, SegmentSourceMarks>();
  for (const set of show.sets) for (const segment of set.segments) segments.set(segment.id, segmentMarks(segment, input, notes));

  const recordingNotes = show.recordings.map((rec) => {
    const own = cited.get(rec.id) ?? [];
    const n = notes.add(`${recordingHeading(rec.type)}`, own.map((c) => citedLine(c, aspectWords(c.aspect))), own);
    return { id: rec.id, notes: notesOf(n) };
  });
  // What each recording supports is known only once every footnote is in.
  const recordings = show.recordings.map((rec, i) => ({
    id: rec.id,
    taper: rec.taper,
    supports: notes.supports.get(rec.id) ?? [],
    notes: recordingNotes[i].notes,
  }));

  return {
    evidence: sourcesLine(kinds),
    claims,
    segments,
    recordings,
    notes: notes.list,
    sources: [...notes.sources.values()],
  };
}

/** The Details rows with the Sources view's footnote marks and extra lines put in. */
export function withSourceMarks(sets: DetailsSet[], marks: Map<number, SegmentSourceMarks>): DetailsSet[] {
  const flat = (lines: DetailLine[]) => lines.map((line) => `${line.label}: ${line.items.join("; ")}.`);
  const row = (r: DetailsRow): DetailsRow => {
    const m = marks.get(r.id);
    return {
      ...r,
      sourceNotes: m?.notes ?? [],
      lines: [...r.lines, ...(m?.lines ?? [])],
      piece: r.piece && {
        ...r.piece,
        blocks: r.piece.blocks.map((block) => {
          const b = marks.get(block.id);
          if (!b) return block;
          return block.kind === "stretch"
            ? { ...block, sourceNotes: b.notes, facts: [...block.facts, ...flat(b.lines)] }
            : { ...block, sourceNotes: b.notes, extra: [...block.extra, ...flat(b.lines)] };
        }),
      },
    };
  };
  return sets.map((set) => ({ ...set, rows: set.rows.map(row) }));
}
