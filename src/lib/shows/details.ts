/**
 * The rows of the Complete view (`?view=complete`, HSA-259; it was the Details view): every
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
import type {
  PublicNote,
  PublicPortionEntry,
  PublicReference,
  PublicRendition,
  PublicSegment,
  PublicSegmentDetails,
  PublicSet,
} from "@/lib/data/public/show-types";
import { improvisedPieces, type ImprovisedPiece } from "@/lib/data/setlist";
import { isTalk, numberSongs, type SongNumber } from "@/lib/data/setlist/numbers";
import { certaintyNote, gapLine, incompleteNote, isOpeningWords, isRefrain, joinWords, passageWords, vocalScopeWords } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { isSongLead } from "@/lib/membership/singers";

import { asideOf, lineupText, songNotes, titleOf } from "@/lib/shows/setlist";
import { NO_SINGERS, singersOfItem, type ItemSingers } from "@/lib/shows/singers";

/** The counting facts the gap line of a song row reads: gap, debut and mark (only, first or final). */
type GapFacts = Parameters<typeof gapLine>[0];

/** One labelled line under a row: "Sung: verse 1, chorus". */
export interface DetailLine {
  label: string;
  items: string[];
}

export interface DetailsRow {
  id: number;
  kind: "song" | "talk" | "piece";
  /** The song's number, or null for no number. */
  number: number | null;
  continued: boolean;
  title: string;
  /** The song page of the work, when the work is public and has a slug (HSA-252). */
  href: string | null;
  /** Short words after the title, such as "to the tune of …". */
  aside: string | null;
  /** The gap line of a counted song ("Gap: 4 shows", "First time in the archive", "Only documented performance"), from the counting module; else null. */
  gap: string | null;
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
}

export interface DetailsSet {
  id: number;
  label: string;
  band: string | null;
  notes: PublicNote[];
  lineup: string[];
  /** Why the setlist of the set is incomplete, in words; null when nothing is claimed. */
  incomplete: string | null;
  rows: DetailsRow[];
}

/** A stretch of the piece's own words, with its delivery. */
export interface ReadingStretch {
  kind: "stretch";
  id: number;
  delivery: string;
  /** The words as heard when public (then `isWords`), else the summary. */
  text: string | null;
  isWords: boolean;
  motifs: string[];
  notes: number[];
  facts: string[];
  /** The Sources view's footnote numbers; empty in Details. */
  sourceNotes: number[];
}

/** A woven song: one line with the opening words of what was sung. */
export interface ReadingWoven {
  kind: "woven";
  id: number;
  title: string;
  /** What was sung: "“When they come…” + chorus", or "passages not noted". */
  sung: string;
  /** This night's changes, and other facts (a gap on the tape). */
  extra: string[];
  motifs: string[];
  notes: number[];
  /** The Sources view's footnote numbers; empty in Details. */
  sourceNotes: number[];
}

export interface ReadingNote {
  number: number;
  text: string;
}

export interface ReadingPiece {
  title: string;
  /** "improvised, with Sugaree woven through". */
  meta: string;
  blocks: (ReadingStretch | ReadingWoven)[];
  notes: ReadingNote[];
}

const EMPTY: PublicSegmentDetails = {
  segmentId: 0,
  wordsAsHeard: null,
  wordsVersion: null,
  tuneVersion: null,
  variants: [],
  portion: [],
  renditions: [],
  motifs: [],
  references: [],
  vocals: [],
};

const CHANGE_WORDS = { ADDED: "added", CHANGED: "changed", LEFT_OUT: "left out" } as const;

/**
 * The passages sung, in order, each by its opening words. A passage a rendition adds or changes
 * is marked; a verse sung again is marked "repeated" (a chorus or refrain repeats by design); a
 * passage left out follows the ones sung.
 */
export function passagesSung(portion: PublicPortionEntry[], renditions: PublicRendition[]): string[] {
  const marks = new Map<number, string>();
  const leftOut: string[] = [];
  for (const r of renditions) {
    if (!r.change) continue;
    const entry = r.portionEntryId ?? (r.passage ? portion.find((p) => p.passage.id === r.passage?.id)?.id : undefined);
    if (r.change === "LEFT_OUT" && (entry === undefined || r.portionEntryId === null)) {
      if (r.passage) leftOut.push(`${passageWords(r.passage)} (left out)`);
    } else if (entry !== undefined) {
      marks.set(entry, CHANGE_WORDS[r.change]);
    }
  }
  const seen = new Set<number>();
  const sung = portion.map((entry) => {
    const repeated = seen.has(entry.passage.id) && !isRefrain(entry.passage);
    seen.add(entry.passage.id);
    const mark = marks.get(entry.id) ?? (repeated ? "repeated" : null);
    return `${passageWords(entry.passage)}${mark ? ` (${mark})` : ""}`;
  });
  return [...sung, ...leftOut];
}

/** Lyric variations: each rendition with a description or public words, by its passage. */
export function lyricVariations(renditions: PublicRendition[]): string[] {
  return renditions.flatMap((r) => {
    if (!r.description && !r.words) return [];
    const where = r.passage ? `${passageWords(r.passage)}: ` : "";
    const words = r.words ? `“${r.words}”` : null;
    return [`${where}${[r.description, words].filter(Boolean).join(" ")}`];
  });
}

/** A reference under a song: "quotes Not Fade Away (possible)". */
function lyricReference(ref: PublicReference): string {
  return `${ref.kind} ${ref.name}${certaintyNote(ref.certainty)}`;
}

/** A name in talk: "Jerry Garcia (person)". */
function namedInTalk(ref: PublicReference): string {
  return `${ref.name} (${ref.what}${ref.kind === "mentions" ? "" : `, ${ref.kind}`}${certaintyNote(ref.certainty).replace(/^ \((.*)\)$/, ", $1")})`;
}

function vocalLines(d: PublicSegmentDetails): string[] {
  // A lead singer for the whole song is already a fact ("Sung by …"); the rest are extras: shared,
  // or of one part only, such as a lead on the bridge. The membership module decides which is which.
  return d.vocals
    .filter((v) => !isSongLead({ role: v.role, passageId: v.passage?.id ?? null, scopeNote: v.scopeNote }))
    .map((v) => {
      const scope = vocalScopeWords(v);
      return `${v.name ?? "a singer who is not named"}, ${v.role.toLowerCase()}${scope ? ` (${scope})` : ""}`;
    });
}

function songLines(d: PublicSegmentDetails): DetailLine[] {
  const lines: DetailLine[] = [];
  const add = (label: string, items: string[]) => {
    if (items.length > 0) lines.push({ label, items });
  };
  add("Version", [d.wordsVersion && `words: ${d.wordsVersion}`, d.tuneVersion && `tune: ${d.tuneVersion}`].filter((x): x is string => Boolean(x)));
  add("Variant", d.variants.map((v) => (v.description ? `${v.name}: ${v.description}` : v.name)));
  add("Sung", passagesSung(d.portion, d.renditions));
  add("Lyric variations", lyricVariations(d.renditions));
  add("In the lyric", d.references.map(lyricReference));
  add("Motifs", d.motifs.map((m) => m.name));
  add("Vocals", vocalLines(d));
  return lines;
}

function deliveryLabel(segment: PublicSegment): string {
  switch (segment.delivery) {
    case "SPOKEN":
      return "Spoken";
    case "PLAYED":
      return "Played";
    case "SUNG_A_CAPPELLA":
      return "Sung a cappella";
    case "RECORDING_PLAYED":
      return "Recording played";
    default:
      return "Sung";
  }
}

/** A note of the reading view: "Jimmy Carter, a person. Mentions." */
function readingNote(ref: PublicReference): string {
  const kind = `${ref.kind.charAt(0).toUpperCase()}${ref.kind.slice(1)}`;
  return `${ref.name} (${ref.what}${certaintyNote(ref.certainty).replace(/^ \((.*)\)$/, ", $1")}). ${kind}.${ref.note ? ` ${ref.note}` : ""}`;
}

/** The opening words of what a woven song sang, from its portion. */
function wovenSung(segment: PublicSegment, d: PublicSegmentDetails): string {
  if (d.portion.length === 0) return segment.portionNote ?? "passages not noted";
  return d.portion
    .map((entry) => {
      const words = passageWords(entry.passage);
      return isOpeningWords(entry.passage) && !isRefrain(entry.passage) ? `“${words}…”` : words;
    })
    .join(" + ");
}

/**
 * The reading view of an improvised piece, from its flat rows (`improvisedPieces`). A row of the
 * piece's own work is a stretch; a row of another work is a woven song. Notes are numbered
 * within the piece.
 */
export function buildReadingPiece(piece: ImprovisedPiece, details: Map<number, PublicSegmentDetails>): ReadingPiece {
  const notes: ReadingNote[] = [];
  const noteFor = (refs: PublicReference[]) =>
    refs.map((ref) => {
      notes.push({ number: notes.length + 1, text: readingNote(ref) });
      return notes.length;
    });
  const woven = new Set<string>();
  const blocks = piece.rows.map((child): ReadingStretch | ReadingWoven => {
    const d = details.get(child.id) ?? EMPTY;
    const motifs = d.motifs.map((m) => m.name);
    if (child.workId === piece.workId) {
      return {
        kind: "stretch",
        id: child.id,
        delivery: deliveryLabel(child),
        text: d.wordsAsHeard ?? child.summary,
        isWords: d.wordsAsHeard !== null,
        motifs,
        notes: noteFor(d.references),
        facts: songNotes(child).filter((fact) => !fact.startsWith("Spoken")),
        sourceNotes: [],
      };
    }
    const title = titleOf(child);
    woven.add(title);
    return {
      kind: "woven",
      id: child.id,
      title,
      sung: wovenSung(child, d),
      extra: [...lyricVariations(d.renditions).map((text) => `This night: ${text}`), ...songNotes(child)],
      motifs,
      notes: noteFor(d.references),
      sourceNotes: [],
    };
  });
  const names = [...woven];
  const meta = names.length > 0 ? `Improvised, with ${joinWords(names)} woven through.` : "Improvised.";
  return { title: titleOf(piece.rows[0]), meta, blocks, notes };
}

interface Builder {
  numbers: Map<number, SongNumber>;
  details: Map<number, PublicSegmentDetails>;
  /** The gap, debut and mark of the one row of each counted song, by segment id (`showStats`). */
  stats: Map<number, GapFacts>;
}

function buildRow(segment: PublicSegment, b: Builder, piece: ImprovisedPiece | null = null): DetailsRow {
  const d = b.details.get(segment.id) ?? EMPTY;
  const n = b.numbers.get(segment.id);
  const base = {
    id: segment.id,
    number: n && !n.continued ? n.number : null,
    continued: n?.continued ?? false,
    title: titleOf(segment),
    href: publicHref("Work", segment.workSlug),
    aside: asideOf(segment),
    gap: null as string | null,
    notes: segment.notes,
    joinsNext: segment.joinsNext,
    text: null,
    isWords: false,
    piece: null,
    sourceNotes: [],
    singers: isTalk(segment) ? NO_SINGERS : singersOfItem(segment),
    fragment: segment.counting === "fragment",
  };
  if (piece) {
    return { ...base, kind: "piece", facts: songNotes(segment), lines: songLines(d), piece: buildReadingPiece(piece, b.details) };
  }
  if (isTalk(segment)) {
    const names = d.references.map(namedInTalk);
    return {
      ...base,
      kind: "talk",
      title: segment.workTitle ? `From the interview ${segment.workTitle}` : "Stage talk",
      href: null,
      facts: songNotes(segment).filter((fact) => !fact.startsWith("Spoken")),
      lines: names.length > 0 ? [{ label: "Names", items: names }] : [],
      text: d.wordsAsHeard ?? segment.summary,
      isWords: d.wordsAsHeard !== null,
    };
  }
  const lines = songLines(d);
  if (d.wordsAsHeard) lines.unshift({ label: "Words as heard", items: [d.wordsAsHeard] });
  const stat = b.stats.get(segment.id);
  return { ...base, kind: "song", gap: stat ? gapLine(stat) : null, facts: songNotes(segment), lines };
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
  const b: Builder = { numbers: numberSongs(sets), details, stats };
  return sets.map((set) => ({
    id: set.id,
    label: set.label,
    band: set.band,
    notes: set.notes,
    lineup: set.lineup.map(lineupText),
    incomplete: incompleteNote(set.incompleteReason),
    rows: buildSetRows(set.segments, b),
  }));
}
