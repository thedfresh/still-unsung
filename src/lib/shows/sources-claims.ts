/**
 * The claims of the Sources view: the show's own claims in reading order, each with its footnote.
 * Pure: no database, no React. Split from `sources.ts` (HSA-384) to keep files under 300 lines.
 */
import type { PublicCertainty, PublicCitation, PublicLineupLine, PublicShow } from "@/lib/data/public/show-types";
import { lineupText } from "@/lib/shows/setlist";
import { CLAIM_NOT_KNOWN, LINEUP_FROM_BAND, aspectWords, certaintyLine, citationText, citedLine, lineupNoteLabel, publicDate } from "@/lib/data/wording";
import { notesOf, type Notes } from "@/lib/shows/sources-notes";

/** A claim in the claims list: "Date: November 14, 1980", with its footnote. */
export interface ClaimLine {
  label: string;
  value: string;
  notes: number[];
  /** The Lineup claim: each person with the footnote of their own citations (HSA-384). */
  parts?: { text: string; notes: number[] }[];
  /** The Lineup claim: a line after the people, when the lineup is the band's. */
  extra?: string;
}

export function lineupCertainty(line: PublicLineupLine, cited: boolean): string | null {
  return certaintyLine(`${line.name}, ${line.role}`, line.certainty, cited);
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
  /** The Lineup claim: the people, each with a footnote of their own (HSA-384). */
  people?: PublicLineupLine[];
  /** The Lineup claim: the lineup is the band's own on this date. */
  fromBand?: boolean;
}

export function claimNote(notes: Notes, claim: Claim, byId: Map<number, PublicCitation[]>): ClaimLine {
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
  const line: ClaimLine = { label: claim.label, value: claim.value, notes: notesOf(n) };
  if (claim.people) {
    line.parts = claim.people.map((person) => {
      const own = byId.get(person.id) ?? [];
      const note = notes.add(lineupNoteLabel(person.name), [lineupCertainty(person, own.length > 0), ...own.map((c) => citationText(c))], own);
      return { text: lineupText(person), notes: notesOf(note) };
    });
    if (claim.fromBand) line.extra = LINEUP_FROM_BAND;
  }
  return line;
}

/** The show's own claims, in reading order: date, status, place, then billing, setlist, lineup, the rest. */
export function showClaims(show: PublicShow, cited: Map<number, PublicCitation[]>): Claim[] {
  const own = cited.get(show.id) ?? [];
  const of = (test: (aspect: string | null) => boolean) => own.filter((c) => test(c.aspect));
  const claims: Claim[] = [
    { label: "Date", value: publicDate(show.date).text, certainty: show.date.dateCertainty, citations: of((a) => DATE_ASPECTS.has(a ?? "")), what: "the date" },
    { label: "Status", value: show.statusWords ?? "took place", certainty: show.statusCertainty, citations: of((a) => a === "SHOW_STATUS"), what: "the status" },
    {
      label: "Place",
      value: show.placeName ? `${show.placeName} (the name this show used)` : CLAIM_NOT_KNOWN,
      certainty: show.placeCertainty,
      citations: of((a) => a === "SHOW_PLACE"),
      what: "the place",
    },
  ];
  const billing = of((a) => a === "SHOW_BILLING");
  if (show.billedAs || billing.length > 0) {
    claims.push({ label: "Billed as", value: show.billedAs ?? "no billing name is recorded", certainty: "CONFIRMED", citations: billing, what: "the billing" });
  }
  // A set's citations support the setlist, each with its claim (the set type, the band). A set's
  // lineup citation and its lineup entries' citations support the lineup, by name (HSA-348), or the setlist when the show has no lineup.
  const setLine = (set: PublicShow["sets"][number], c: PublicCitation) => ({ line: citedLine(c, [set.label || "set", aspectWords(c.aspect)].filter(Boolean).join(", ")), citation: c });
  const setCitations = show.sets.flatMap((set) => (cited.get(set.id) ?? []).filter((c) => c.aspect !== "SHOW_LINEUP").map((c) => setLine(set, c)));
  const setLineup = show.sets.flatMap((set) => [
    ...(cited.get(set.id) ?? []).filter((c) => c.aspect === "SHOW_LINEUP").map((c) => setLine(set, c)),
    ...set.lineup.flatMap((line) => (cited.get(line.id) ?? []).map((c) => ({ line: citedLine(c, `${set.label || "set"}, ${line.name}`), citation: c }))),
  ]);
  const lineup = of((a) => a === "SHOW_LINEUP");
  // With no show-level lineup, a Lineup claim would read "not known" over the set lines: the set lines stay with the setlist.
  const lineupClaim = show.lineup.length > 0 || lineup.length > 0;
  claims.push({
    label: "Setlist",
    value: show.sets.length > 0 ? "as below" : CLAIM_NOT_KNOWN,
    certainty: "CONFIRMED",
    citations: of((a) => a === "SHOW_SETLIST"),
    what: "the setlist",
    prefixed: lineupClaim ? setCitations : [...setCitations, ...setLineup],
  });
  if (lineupClaim) {
    // The Sources view has no Who played card (HSA-384): the claim names the people itself.
    const people = show.lineup.map(lineupText).join("; ");
    claims.push({
      label: "Lineup",
      value: people || CLAIM_NOT_KNOWN,
      certainty: "CONFIRMED",
      citations: lineup,
      what: "the lineup",
      prefixed: setLineup,
      people: show.lineup,
      fromBand: show.lineupFromBand,
    });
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
export function billClaims(show: PublicShow, cited: Map<number, PublicCitation[]>): Claim[] {
  if (show.bill.length === 0) return [{ label: "Bill", value: "none recorded", certainty: "CONFIRMED", citations: [], what: "the bill" }];
  return show.bill.map((entry) => ({
    label: "Bill",
    value: `${entry.name} (${entry.role})`,
    certainty: entry.certainty,
    citations: cited.get(entry.id) ?? [],
    what: "this bill entry",
  }));
}
