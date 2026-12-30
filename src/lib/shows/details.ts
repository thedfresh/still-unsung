/**
 * The rows of the Verbose view (`?view=verbose`, HSA-259; it was the Details view): every
 * public segment in order, from the public read layer. Pure functions: no database, no React. The rules (the view-level grid,
 * column "Details"):
 *
 * - Every segment is a row, in order. Stage talk sits in its place, with what it names.
 * - A song shows the notes the Show view leaves out (cuts, gaps, who sang, a guest), as plain lines under its title, plus: the
 *   version and variants when not the usual ones, the passages sung by their opening words
 *   (never a code), lyric variations, quotes and allusions, motifs heard and shared or scoped
 *   vocals.
 * - Numbers follow the counting rules: one per counted song; a later part says "continued".
 * - A set is a flat list (item 148). An improvised piece (a run that holds spoken stretches of
 *   one work with other songs woven between, such as Independence Day) shows as one reading
 *   view in place of its rows.
 * - Text policy until HSA-199 is decided: the words as heard and a rendition's words show only
 *   when the segment's words are public; the read layer never returns them otherwise.
 */
import type { PublicNote, PublicReference, PublicSegment, PublicSegmentDetails, PublicSet } from "@/lib/data/public/show-types";
import { improvisedPieces, type ImprovisedPiece } from "@/lib/data/setlist";
import { isTalk, numberSongs, type SongNumber } from "@/lib/data/setlist/numbers";
import { HUNTER_PROBABLY_SAT_OUT_NOTE, HUNTER_SAT_OUT_NOTE, publicCertaintyNote, gapLine, incompleteNote } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";

import { EMPTY, songLines, type DetailLine } from "@/lib/shows/details-lines";
import { buildReadingPiece, type ReadingPiece } from "@/lib/shows/reading-piece";
import { asideOf, lineupText, setAbsenceSaid, shownSetLineup, songNotes, markedTitleOf } from "@/lib/shows/setlist";
import { NO_SINGERS, singersOfItem, type ItemSingers } from "@/lib/shows/singers";

export type { DetailLine } from "@/lib/shows/details-lines";
export type { ReadingPiece } from "@/lib/shows/reading-piece";

/** The counting facts the gap line of a song row reads: gap, debut and mark (only, first or final). */
type GapFacts = Parameters<typeof gapLine>[0];

export interface DetailsRow {
  id: number;
  kind: "song" | "talk" | "piece";
  /** The song's number, or null for no number. */
  number: number | null;
  continued: boolean;
  title: string;
  /** The doubt that it is this song, for the "?" mark; left out when it is certain. */
  doubt?: string;
  /** The song page of the work, when the work is public and has a slug (HSA-252). */
  href: string | null;
  /** Short words after the title, such as "to the tune of …". */
  aside: string | null;
  /** The gap line of a counted song ("4", "First known performance", "Only documented performance"), from the counting module; else null. */
  gap: string | null;
  /** The gap in shows, what the Gap column sorts by (HSA-557); null for a debut, an only play and any row with no gap. */
  gapShows: number | null;
  /** The notes the Show view leaves out: cuts, gaps, who sang, a guest. */
  facts: string[];
  notes: PublicNote[];
  lines: DetailLine[];
  /** For talk: the words as heard when public (then `isWords`), else the summary. */
  text: string | null;
  isWords: boolean;
  joinsNext: boolean;
  /** The reading view, for an improvised piece. */
  piece: ReadingPiece | null;
  /** The Sources view's footnote numbers for this row (`src/lib/shows/sources.ts`); empty in Details. */
  sourceNotes: number[];
  /** Who sang the song (`singersOfItem`): someone other than Hunter puts the title in the singer colour. No one for talk. */
  singers: ItemSingers;
  /** A fragment or tease (the counting module's mark): the title reads "fragment of X". */
  fragment: boolean;
  /** Hunter sat out this row, or its whole set (the counting module's `hunterSatOutIds`): the row is grey (item 153). */
  satOut: boolean;
}

export interface DetailsSet {
  id: number;
  label: string;
  band: string | null;
  notes: PublicNote[];
  lineup: string[];
  /** Why the setlist of the set is incomplete, in words; null when nothing is claimed. */
  incomplete: string | null;
  /** Hunter sat out the whole set: an empty set says so (`emptySetWords`). */
  satOut: boolean;
  rows: DetailsRow[];
}


/** A name in talk: "Jerry Garcia (person)". */
function namedInTalk(ref: PublicReference): string {
  return `${ref.name} (${ref.what}${ref.kind === "mentions" ? "" : `, ${ref.kind}`}${publicCertaintyNote(ref.certainty).replace(/^ \((.*)\)$/, ", $1")})`;
}



interface Builder {
  numbers: Map<number, SongNumber>;
  details: Map<number, PublicSegmentDetails>;
  /** The gap, debut and mark of the one row of each counted song, by segment id (`showStats`). */
  stats: Map<number, GapFacts>;
  /** Hunter sat out the whole set: its rows are grey. */
  setSatOut: boolean;
  /** The set's own lineup line says so (`setAbsenceSaid`): then no row repeats the footnote. */
  setSaid: boolean;
}

/**
 * The facts of a row (`songNotes`). When the set's lineup line says Hunter sat out, the set says so
 * once, not each row. When only a private entry says it, each song row keeps the footnote.
 */
function factsOf(segment: PublicSegment, b: Builder): string[] {
  const facts = songNotes(segment);
  if (!b.setSaid && !b.setSatOut) return facts;
  // The set's absence covers the song's own, with its doubt.
  const rest = facts.filter((fact) => fact !== HUNTER_SAT_OUT_NOTE && fact !== HUNTER_PROBABLY_SAT_OUT_NOTE);
  return b.setSaid || isTalk(segment) ? rest : [...rest, HUNTER_SAT_OUT_NOTE];
}

function buildRow(segment: PublicSegment, b: Builder, piece: ImprovisedPiece | null = null): DetailsRow {
  const d = b.details.get(segment.id) ?? EMPTY;
  const n = b.numbers.get(segment.id);
  const base = {
    id: segment.id,
    number: n && !n.continued ? n.number : null,
    continued: n?.continued ?? false,
    ...markedTitleOf(segment),
    href: publicHref("Work", segment.workSlug),
    aside: asideOf(segment),
    gap: null as string | null,
    gapShows: null as number | null,
    notes: segment.notes,
    joinsNext: segment.joinsNext,
    text: null,
    isWords: false,
    piece: null,
    sourceNotes: [],
    singers: isTalk(segment) ? NO_SINGERS : singersOfItem(segment),
    fragment: segment.counting === "fragment",
    satOut: b.setSatOut || segment.hunterSatOut,
  };
  if (piece) {
    return { ...base, kind: "piece", facts: factsOf(segment, b), lines: songLines(d), piece: buildReadingPiece(piece, b.details) };
  }
  if (isTalk(segment)) {
    const names = d.references.map(namedInTalk);
    return {
      ...base,
      kind: "talk",
      title: segment.workTitle ? `From the interview ${segment.workTitle}` : "Stage talk",
      href: null,
      facts: factsOf(segment, b).filter((fact) => !fact.startsWith("Spoken")),
      lines: names.length > 0 ? [{ label: "Names", items: names }] : [],
      text: d.wordsAsHeard ?? segment.summary,
      isWords: d.wordsAsHeard !== null,
    };
  }
  const lines = songLines(d);
  if (d.wordsAsHeard) lines.unshift({ label: "Words as heard", items: [d.wordsAsHeard] });
  const stat = b.stats.get(segment.id);
  const gapShows = stat && stat.mark !== "only" && !stat.debut ? stat.gap : null;
  return { ...base, kind: "song", gap: stat ? gapLine(stat) : null, gapShows, facts: factsOf(segment, b), lines };
}

/** The rows of one set. An improvised piece takes the place of its rows: one row, the reading view. */
function buildSetRows(segments: PublicSegment[], b: Builder): DetailsRow[] {
  const pieces = new Map(improvisedPieces(segments).map((piece) => [piece.start, piece]));
  const rows: DetailsRow[] = [];
  for (let at = 0; at < segments.length; at += 1) {
    const piece = pieces.get(at) ?? null;
    rows.push(buildRow(segments[at], b, piece));
    if (piece) at += piece.rows.length - 1;
  }
  return rows;
}

/** The sets of the Details view, every public segment in order. */
export function buildDetailsRows(
  sets: PublicSet[],
  details: Map<number, PublicSegmentDetails>,
  stats: Map<number, GapFacts> = new Map(),
): DetailsSet[] {
  const numbers = numberSongs(sets);
  return sets.map((set) => ({
    id: set.id,
    label: set.label,
    band: set.band,
    notes: set.notes,
    lineup: shownSetLineup(set).map(lineupText),
    satOut: set.hunterSatOut,
    incomplete: incompleteNote(set.incompleteReason),
    rows: buildSetRows(set.segments, { numbers, details, stats, setSatOut: set.hunterSatOut, setSaid: setAbsenceSaid(set) }),
  }));
}
