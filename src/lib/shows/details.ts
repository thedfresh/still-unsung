/**
 * The rows of the Details view (`?view=details`, HSA-259): every public segment in order, from
 * the public read layer. Pure functions: no database, no React. The rules (the view-level grid,
 * column "Details"):
 *
 * - Every segment is a row, in order. Stage talk sits in its place, with what it names.
 * - A song shows what the Show view puts in footnotes, as plain lines under its title, plus: the
 *   version and variants when not the usual ones, the passages sung by their opening words
 *   (never a code), lyric variations, quotes and allusions, motifs heard and shared or scoped
 *   vocals.
 * - Numbers follow the counting rules: one per counted song; a later part says "continued".
 * - A container shows its parts inside it. An improvised piece (a container whose parts include
 *   stretches of its own work, such as Independence Day) shows as a reading view instead.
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
import { isTalk, numberSongs, type SongNumber } from "@/lib/shows/numbering";
import { isOpeningWords, isRefrain, passageWords } from "@/lib/shows/passage-words";
import { publicHref } from "@/lib/record-links";
import { certaintyNote } from "@/lib/shows/review-words";
import { lineupText, songNotes } from "@/lib/shows/setlist";

/** One labelled line under a row: "Sung: verse 1, chorus". */
export interface DetailLine {
  label: string;
  items: string[];
}

export interface DetailsRow {
  id: number;
  kind: "song" | "talk" | "container" | "piece";
  /** The song's number, or null for no number. */
  number: number | null;
  continued: boolean;
  title: string;
  /** The song page of the work, when the work is public and has a slug (HSA-252). */
  href: string | null;
  /** Short words after the title, such as "to the tune of …". */
  aside: string | null;
  /** What the Show view puts in footnotes: partial, cut, who sang, a guest. */
  facts: string[];
  notes: PublicNote[];
  lines: DetailLine[];
  /** For talk: the words as heard when public (then `isWords`), else the summary. */
  text: string | null;
  isWords: boolean;
  joinsNext: boolean;
  children: DetailsRow[];
  /** The reading view, for an improvised piece. */
  piece: ReadingPiece | null;
  /** The Sources view's footnote numbers for this row (`src/lib/shows/sources.ts`); empty in Details. */
  sourceNotes: number[];
}

export interface DetailsSet {
  id: number;
  label: string;
  band: string | null;
  notes: PublicNote[];
  lineup: string[];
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

export function titleOf(segment: PublicSegment): string {
  if (segment.workIsHidden) return "Title not public";
  if (segment.workTitle !== null) return `${segment.workTitle}${certaintyNote(segment.workCertainty)}`;
  if (segment.delivery === "RECORDING_PLAYED") return "Recording played";
  return segment.children.length > 0 ? "Medley" : "Unknown song";
}

function asideOf(segment: PublicSegment): string | null {
  if (!segment.tuneFrom) return null;
  return `to the tune of ${segment.tuneFrom.title ?? "a song whose title is not public"}${certaintyNote(segment.tuneFrom.certainty)}`;
}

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
  // A lead singer for the whole song is already a fact ("Sung by …"); the rest are shared or scoped.
  return d.vocals
    .filter((v) => v.role !== "LEAD" || v.passage !== null || Boolean(v.scopeNote))
    .map((v) => {
      const scope = v.passage ? passageWords(v.passage) : v.scopeNote;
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

/** True when a container is an improvised piece: some of its parts are stretches of its own work. */
export function isImprovisedPiece(segment: PublicSegment): boolean {
  return segment.workId !== null && segment.children.some((child) => child.workId === segment.workId && child.children.length === 0);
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

/** The reading view of an improvised piece. Notes are numbered within the piece. */
export function buildReadingPiece(container: PublicSegment, details: Map<number, PublicSegmentDetails>): ReadingPiece {
  const notes: ReadingNote[] = [];
  const noteFor = (refs: PublicReference[]) =>
    refs.map((ref) => {
      notes.push({ number: notes.length + 1, text: readingNote(ref) });
      return notes.length;
    });
  const woven = new Set<string>();
  const blocks = container.children.map((child): ReadingStretch | ReadingWoven => {
    const d = details.get(child.id) ?? EMPTY;
    const motifs = d.motifs.map((m) => m.name);
    if (child.workId === container.workId) {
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
  return { title: titleOf(container), meta, blocks, notes };
}

function joinWords(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

interface Builder {
  numbers: Map<number, SongNumber>;
  details: Map<number, PublicSegmentDetails>;
}

function buildRow(segment: PublicSegment, b: Builder): DetailsRow {
  const d = b.details.get(segment.id) ?? EMPTY;
  const n = b.numbers.get(segment.id);
  const base = {
    id: segment.id,
    number: n && !n.continued ? n.number : null,
    continued: n?.continued ?? false,
    title: titleOf(segment),
    href: publicHref("Work", segment.workSlug),
    aside: asideOf(segment),
    notes: segment.notes,
    joinsNext: segment.joinsNext,
    text: null,
    isWords: false,
    children: [] as DetailsRow[],
    piece: null,
    sourceNotes: [],
  };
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
  if (isImprovisedPiece(segment)) {
    return { ...base, kind: "piece", facts: songNotes(segment), lines: songLines(d), piece: buildReadingPiece(segment, b.details) };
  }
  const lines = songLines(d);
  if (d.wordsAsHeard) lines.unshift({ label: "Words as heard", items: [d.wordsAsHeard] });
  return {
    ...base,
    kind: segment.children.length > 0 ? "container" : "song",
    facts: songNotes(segment),
    lines,
    children: segment.children.map((child) => buildRow(child, b)),
  };
}

/** The sets of the Details view, every public segment in order. */
export function buildDetailsRows(sets: PublicSet[], details: Map<number, PublicSegmentDetails>): DetailsSet[] {
  const b: Builder = { numbers: numberSongs(sets), details };
  return sets.map((set) => ({
    id: set.id,
    label: set.label,
    band: set.band,
    notes: set.notes,
    lineup: set.lineup.map(lineupText),
    rows: set.segments.map((segment) => buildRow(segment, b)),
  }));
}
