/**
 * The reading view of an improvised piece, as data (Complete and Sources views). Pure functions:
 * no database, no React. Split from `details.ts` (HSA-384) to keep each file under 300 lines.
 */
import type { PublicReference, PublicSegment, PublicSegmentDetails } from "@/lib/data/public/show-types";
import type { ImprovisedPiece } from "@/lib/data/setlist";
import { publicCertaintyNote, isOpeningWords, isRefrain, joinWords, passageWords } from "@/lib/data/wording";
import { EMPTY, lyricVariationParts, type LyricVariation } from "@/lib/shows/details-lines";
import { songNotes, titleOf } from "@/lib/shows/setlist";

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
  /** This night's changes, and other facts (a gap on the tape). Generated words. */
  extra: string[];
  /** The curator's description of each of this night's changes: Markdown, shown through `PublicText`. */
  curatorNotes: string[];
  motifs: string[];
  notes: number[];
  /** The Sources view's footnote numbers; empty in Details. */
  sourceNotes: number[];
}

export interface ReadingNote {
  number: number;
  /** Generated words: the name, what it is, the kind and the certainty. */
  text: string;
  /** The curator's note on the reference: Markdown, shown through `PublicText`. Null with none. */
  note: string | null;
}

export interface ReadingPiece {
  title: string;
  /** "improvised, with Sugaree woven through". */
  meta: string;
  blocks: (ReadingStretch | ReadingWoven)[];
  notes: ReadingNote[];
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

/** The generated words of a note of the reading view: "Jimmy Carter (person). Mentions." The curator's note is kept apart. */
function readingNote(ref: PublicReference): ReadingNote["text"] {
  const kind = `${ref.kind.charAt(0).toUpperCase()}${ref.kind.slice(1)}`;
  return `${ref.name} (${ref.what}${publicCertaintyNote(ref.certainty).replace(/^ \((.*)\)$/, ", $1")}). ${kind}.`;
}

/** One of this night's changes, in generated words: the passage and the public words. The description is the curator's. */
function variationLine(v: LyricVariation): string {
  const head = [v.where, v.words && `“${v.words}”`].filter(Boolean).join(": ");
  return head ? `This night: ${head}` : "This night";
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
      notes.push({ number: notes.length + 1, text: readingNote(ref), note: ref.note?.trim() || null });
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
    const variations = lyricVariationParts(d.renditions);
    woven.add(title);
    return {
      kind: "woven",
      id: child.id,
      title,
      sung: wovenSung(child, d),
      extra: [...variations.map(variationLine), ...songNotes(child)],
      curatorNotes: variations.flatMap((v) => (v.description ? [v.description] : [])),
      motifs,
      notes: noteFor(d.references),
      sourceNotes: [],
    };
  });
  const names = [...woven];
  const meta = names.length > 0 ? `Improvised, with ${joinWords(names)} woven through.` : "Improvised.";
  return { title: titleOf(piece.rows[0]), meta, blocks, notes };
}
