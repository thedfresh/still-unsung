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
import type {
  PublicCertainty,
  PublicCitation,
  PublicLineupLine,
  PublicSegment,
  PublicSegmentSources,
  PublicShow,
  PublicShowSources,
} from "@/lib/data/public/show-types";
import type { DetailLine, DetailsRow, DetailsSet } from "@/lib/shows/details";
import { lineupText, titleOf } from "@/lib/shows/setlist";
import { isTalk } from "@/lib/data/setlist/numbers";
import { aspectWords, certaintyLine, certaintyNote, citationText, citedLine, publicDate, recordingHeading, sourceKeys } from "@/lib/data/wording";
import { sourcesLine } from "@/lib/shows/sources-line";

/** One footnote: the claim, then one line per reason (a certainty, a citation, a transcriber). */
export interface SourceNote {
  number: number;
  claim: string;
  lines: string[];
}

/** A claim in the claims list: "Date: November 14, 1980", with its footnote. */
export interface ClaimLine {
  label: string;
  value: string;
  notes: number[];
}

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

/** One entry of the full source list: a source, a recording or a contributor, with its footnotes. */
export interface SourceListEntry {
  key: string;
  label: string;
  notes: number[];
}

export interface ShowSourcesView {
  /** The kinds of evidence, as the Show view's sources line names them. */
  evidence: string[];
  /** The show's claims in reading order, one row per bill entry among them. */
  claims: ClaimLine[];
  segments: Map<number, SegmentSourceMarks>;
  /** The footnotes of the show's lineup lines, by line ID. */
  lineup: Map<number, number[]>;
  recordings: RecordingSources[];
  notes: SourceNote[];
  sources: SourceListEntry[];
}

/** Collects the footnotes in reading order, with the source list and what each recording supports. */
class Notes {
  readonly list: SourceNote[] = [];
  readonly sources = new Map<string, SourceListEntry>();
  readonly supports = new Map<number, { claim: string; note: number }[]>();

  /** Add a footnote when it has lines. Returns its number, or null for none. */
  add(claim: string, lines: (string | null)[], citations: PublicCitation[]): number | null {
    const kept = lines.filter((line): line is string => Boolean(line));
    if (kept.length === 0) return null;
    const number = this.list.length + 1;
    this.list.push({ number, claim, lines: kept });
    for (const c of citations) {
      for (const { key, label } of sourceKeys(c)) {
        const entry = this.sources.get(key) ?? { key, label, notes: [] };
        if (!entry.notes.includes(number)) entry.notes.push(number);
        this.sources.set(key, entry);
      }
      if (c.recording) {
        const list = this.supports.get(c.recording.id) ?? [];
        if (!list.some((s) => s.note === number)) list.push({ claim, note: number });
        this.supports.set(c.recording.id, list);
      }
    }
    return number;
  }
}

const notesOf = (n: number | null): number[] => (n === null ? [] : [n]);

function byEntity(citations: PublicCitation[]): Map<number, PublicCitation[]> {
  const out = new Map<number, PublicCitation[]>();
  for (const c of citations) out.set(c.entityId, [...(out.get(c.entityId) ?? []), c]);
  return out;
}

const DATE_ASPECTS = new Set(["SHOW_DATE", "SHOW_TIME"]);
const SHOW_ASPECTS = new Set([...DATE_ASPECTS, "SHOW_PLACE", "SHOW_STATUS", "SHOW_BILLING", "SHOW_SETLIST", "SHOW_LINEUP"]);

interface Claim {
  label: string;
  value: string;
  certainty: PublicCertainty;
  citations: PublicCitation[];
  /** The certainty's subject in words, for "the date: probable". */
  what: string;
  /** Lines before the citations, such as a set's lineup. */
  prefixed?: { line: string; citation: PublicCitation }[];
}

function claimNote(notes: Notes, claim: Claim): ClaimLine {
  const cited = claim.citations.length > 0 || (claim.prefixed?.length ?? 0) > 0;
  const n = notes.add(
    `${claim.label}: ${claim.value}`,
    [
      certaintyLine(claim.what, claim.certainty, cited),
      ...claim.citations.map((c) => citationText(c)),
      ...(claim.prefixed ?? []).map((p) => p.line),
    ],
    [...claim.citations, ...(claim.prefixed ?? []).map((p) => p.citation)],
  );
  return { label: claim.label, value: claim.value, notes: notesOf(n) };
}

/** The show's own claims, in reading order: date, status, place, then billing, setlist, lineup, the rest. */
function showClaims(show: PublicShow, cited: Map<number, PublicCitation[]>): Claim[] {
  const own = cited.get(show.id) ?? [];
  const of = (test: (aspect: string | null) => boolean) => own.filter((c) => test(c.aspect));
  const claims: Claim[] = [
    { label: "Date", value: publicDate(show.date).text, certainty: show.date.dateCertainty, citations: of((a) => DATE_ASPECTS.has(a ?? "")), what: "the date" },
    { label: "Status", value: show.statusWords ?? "took place", certainty: show.statusCertainty, citations: of((a) => a === "SHOW_STATUS"), what: "the status" },
    {
      label: "Place",
      value: show.placeName ? `${show.placeName} (the name this show used)` : "not known",
      certainty: show.placeCertainty,
      citations: of((a) => a === "SHOW_PLACE"),
      what: "the place",
    },
  ];
  const billing = of((a) => a === "SHOW_BILLING");
  if (show.billedAs || billing.length > 0) {
    claims.push({ label: "Billed as", value: show.billedAs ?? "no billing name is recorded", certainty: "CONFIRMED", citations: billing, what: "the billing" });
  }
  // A set's citations support the setlist, each with its claim (the set type, the band); its lineup entries' citations follow, by name.
  const setCitations = show.sets.flatMap((set) =>
    (cited.get(set.id) ?? []).map((c) => ({ line: citedLine(c, [set.label || "set", aspectWords(c.aspect)].filter(Boolean).join(", ")), citation: c })),
  );
  const setLineup = show.sets.flatMap((set) =>
    set.lineup.flatMap((line) => (cited.get(line.id) ?? []).map((c) => ({ line: citedLine(c, `${set.label || "set"}, ${line.name}`), citation: c }))),
  );
  claims.push({
    label: "Setlist",
    value: show.sets.length > 0 ? "as below" : "not known",
    certainty: "CONFIRMED",
    citations: of((a) => a === "SHOW_SETLIST"),
    what: "the setlist",
    prefixed: [...setCitations, ...setLineup],
  });
  const lineup = of((a) => a === "SHOW_LINEUP");
  if (show.lineup.length > 0 || lineup.length > 0) {
    // The Sources view has no Who played card (HSA-384): the claim names the people itself.
    const people = show.lineup.map(lineupText).join("; ");
    claims.push({ label: "Lineup", value: people || "not known", certainty: "CONFIRMED", citations: lineup, what: "the lineup" });
  }
  const other = of((a) => !SHOW_ASPECTS.has(a ?? ""));
  if (other.length > 0) {
    claims.push({
      label: "The show",
      value: "the whole record",
      certainty: "CONFIRMED",
      citations: [],
      what: "the show",
      prefixed: other.map((c) => ({ line: citedLine(c, aspectWords(c.aspect)), citation: c })),
    });
  }
  return claims;
}

/** One claim per bill row (item 82), or one "none recorded" line. */
function billClaims(show: PublicShow, cited: Map<number, PublicCitation[]>): Claim[] {
  if (show.bill.length === 0) return [{ label: "Bill", value: "none recorded", certainty: "CONFIRMED", citations: [], what: "the bill" }];
  return show.bill.map((entry) => ({
    label: "Bill",
    value: `${entry.name} (${entry.role})`,
    certainty: entry.certainty,
    citations: cited.get(entry.id) ?? [],
    what: "this bill entry",
  }));
}

function firstKnownLine(sources: PublicSegmentSources): DetailLine[] {
  const items = sources.firstKnown.flatMap((f) => {
    const parts = [f.from ? `first known from ${f.from}` : null, f.origin ? `origin: ${f.origin}${certaintyNote(f.originCertainty)}` : null].filter(Boolean);
    return parts.length > 0 ? [`${f.label}: ${parts.join("; ")}`] : [];
  });
  return items.length > 0 ? [{ label: "First known from", items }] : [];
}

function lineupCertainty(line: PublicLineupLine, cited: boolean): string | null {
  return certaintyLine(`${line.name}, ${line.role}`, line.certainty, cited);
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

/** The Sources view of a show: its claims, footnotes, recordings and source list. */
export function buildShowSources(show: PublicShow, sources: PublicShowSources): ShowSourcesView {
  const notes = new Notes();
  const cited = byEntity(sources.citations);
  const input: SourcesInput = { show, sources, cited };
  const own = showClaims(show, cited);
  // The bill follows the place, as in the header.
  const claims = [...own.slice(0, 3), ...billClaims(show, cited), ...own.slice(3)].map((claim) => claimNote(notes, claim));

  const segments = new Map<number, SegmentSourceMarks>();
  for (const set of show.sets) for (const segment of set.segments) segments.set(segment.id, segmentMarks(segment, input, notes));

  const lineup = new Map<number, number[]>();
  for (const line of show.lineup) {
    const lineCitations = cited.get(line.id) ?? [];
    const n = notes.add(`Who played: ${line.name}`, [lineupCertainty(line, lineCitations.length > 0), ...lineCitations.map((c) => citationText(c))], lineCitations);
    lineup.set(line.id, notesOf(n));
  }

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
    evidence: sourcesLine(show.citations),
    claims,
    segments,
    lineup,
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
