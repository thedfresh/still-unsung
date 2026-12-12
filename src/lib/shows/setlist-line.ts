/**
 * The line of one set in the Compact view (HSA-491, a working draft of the rules, user
 * 2026-12-12). Pure: no database, no React.
 *
 * - **In the line:** every piece that is not a fragment, in show order: complete, partial and
 *   aborted songs. Talk is not in the line: the Stage talk section holds it.
 * - **A fragment or tease** (the counting module's mark) leaves the line and becomes a note on the
 *   piece beside it: "Contains" between two parts of one work, "Preceded by" before the next
 *   piece of its run, "Followed by" at the end of a run. A run of fragments only goes on the
 *   first piece of the next run, else the last piece before it.
 * - **Two parts of one work side by side**, once fragments are out, read once.
 * - **A standard medley** (`STANDARD_MEDLEYS`): a stretch of its two works only reads as one
 *   piece, "Peggy-O / Dire Wolf".
 * - **Partial** is a note only when the work is in the set once: a song split in a set is read
 *   as the whole song. An aborted song keeps its place, with a note.
 * - A set of fragments only keeps them in the line, each with a note, so the set does not vanish.
 *
 * The notes come back as text; `numberNotes` gives each text one number in the whole show.
 */
import type { PublicSegment } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { runs } from "@/lib/data/setlist/runs";
import { medleyOf } from "@/lib/data/setlist/standard-medleys";
import { fragmentNote, loneFragmentNote, partialNote, stoppedNote, type FragmentPlace } from "@/lib/data/wording";
import type { ItemSingers } from "@/lib/shows/singers";

/** One title of a line piece: two for a standard medley. */
export interface LineTitle {
  id: number;
  title: string;
  /** The song page of the work, when the work is public and has a slug. */
  href: string | null;
  /** Short words after the title: "to the tune of …", "possible". Null with none. */
  aside: string | null;
  singers: ItemSingers;
  /** Hunter sat out this song, or its set (item 153). */
  satOut: boolean;
}

/** One piece of the Compact line. */
export interface LineEntry {
  /** The first segment of the piece. */
  id: number;
  /** Every segment the piece stands for, fragments in its notes too: each keeps its link target. */
  ids: number[];
  titles: LineTitle[];
  /** The note texts of the piece, in reading order. */
  notes: string[];
  /** The note numbers of the piece (`numberNotes`), in the order of `notes`. */
  marks: number[];
  joinsNext: boolean;
  satOut: boolean;
}

/** A piece while the line is built: its segments and the fragments beside it. */
interface Piece {
  segments: PublicSegment[];
  inside: PublicSegment[];
  before: PublicSegment[];
  after: PublicSegment[];
}

const isFragment = (segment: PublicSegment): boolean => segment.counting === "fragment";

/** The set's segments without talk. A talk's segue passes on only when the talk itself runs into the next piece. */
function withoutTalk(segments: readonly PublicSegment[]): PublicSegment[] {
  const out: PublicSegment[] = [];
  for (const segment of segments) {
    if (!isTalk(segment)) {
      out.push(segment);
      continue;
    }
    const last = out.at(-1);
    if (last && last.joinsNext && !segment.joinsNext) out[out.length - 1] = { ...last, joinsNext: false };
  }
  return out;
}

const sameWork = (a: PublicSegment, b: PublicSegment): boolean => a.workId !== null && a.workId === b.workId;

/** The pieces of one run: each fragment beside the piece it touches, and two parts of one work side by side as one. */
function piecesOf(run: readonly PublicSegment[]): { pieces: Piece[]; loose: PublicSegment[] } {
  const pieces: Piece[] = [];
  let pending: PublicSegment[] = [];
  for (const segment of run) {
    if (isFragment(segment)) {
      pending.push(segment);
      continue;
    }
    const last = pieces.at(-1);
    if (last && sameWork(last.segments[0], segment)) {
      last.segments.push(segment);
      last.inside.push(...pending);
    } else {
      pieces.push({ segments: [segment], inside: [], before: pending, after: [] });
    }
    pending = [];
  }
  if (pieces.length === 0) return { pieces, loose: pending };
  pieces[pieces.length - 1].after.push(...pending);
  return { pieces, loose: [] };
}

/** A stretch of a standard medley's two works only, both present, reads as one piece. */
function joinMedleys(pieces: readonly Piece[]): Piece[][] {
  const groups: Piece[][] = [];
  let at = 0;
  while (at < pieces.length) {
    const medley = medleyOf(pieces[at].segments[0].workSlug);
    let end = at;
    if (medley) while (end + 1 < pieces.length && medley.slugs.includes(pieces[end + 1].segments[0].workSlug ?? "")) end += 1;
    const slugs = new Set(pieces.slice(at, end + 1).map((piece) => piece.segments[0].workSlug));
    if (medley && end > at && medley.slugs.every((slug) => slugs.has(slug))) {
      groups.push(pieces.slice(at, end + 1));
      at = end + 1;
    } else {
      groups.push([pieces[at]]);
      at += 1;
    }
  }
  return groups;
}

/** The one delivery all the fragments share, else null. */
function sharedDelivery(fragments: readonly PublicSegment[]): string | null {
  const kinds = new Set(fragments.map((fragment) => fragment.delivery));
  return kinds.size === 1 ? ([...kinds][0] ?? null) : null;
}

function fragmentText(place: FragmentPlace, fragments: readonly PublicSegment[]): string {
  return fragmentNote(place, fragments.map((fragment) => fragment.workTitle ?? "an unknown song"), sharedDelivery(fragments));
}

/** How often each public work is in the set outside fragments: a work in the set once can be partial. */
function workCounts(segments: readonly PublicSegment[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const segment of segments) if (!isFragment(segment) && segment.workId !== null) counts.set(segment.workId, (counts.get(segment.workId) ?? 0) + 1);
  return counts;
}

interface Built {
  pieces: Piece[];
  entry: LineEntry;
}

/** The line of one set. `titleOf` gives a segment's title as the setlist shows it. */
export function setLine(segments: readonly PublicSegment[], titleOf: (segment: PublicSegment) => LineTitle): LineEntry[] {
  const rows = withoutTalk(segments);
  const counts = workCounts(rows);
  const pieces = runs(rows).map(piecesOf);
  if (pieces.every((run) => run.pieces.length === 0)) return loneFragments(rows, titleOf);
  const built: Built[][] = pieces.map((run) => joinMedleys(run.pieces).map((group) => ({ pieces: group, entry: entryOf(group, titleOf) })));
  // A run of fragments only: on the first piece of the next run, else on the last piece before it.
  pieces.forEach((run, at) => {
    if (run.loose.length === 0) return;
    const next = built.slice(at + 1).find((line) => line.length > 0)?.[0];
    if (next) next.pieces[0].before.unshift(...run.loose);
    else built.slice(0, at).reverse().find((line) => line.length > 0)?.at(-1)?.pieces.at(-1)?.after.push(...run.loose);
  });
  return built.flatMap((line) =>
    line.map(({ pieces, entry }, at): LineEntry => ({ ...entry, ...notesOf(pieces, counts), joinsNext: at < line.length - 1 })),
  );
}

function entryOf(pieces: readonly Piece[], titleOf: (segment: PublicSegment) => LineTitle): LineEntry {
  const segments = pieces.flatMap((piece) => piece.segments);
  const medley = pieces.length > 1 ? medleyOf(segments[0].workSlug) : null;
  const firsts = medley ? medley.slugs.map((slug) => segments.find((segment) => segment.workSlug === slug)!) : [segments[0]];
  const titles = firsts.map(titleOf);
  return { id: segments[0].id, ids: [], titles, notes: [], marks: [], joinsNext: false, satOut: titles.every((title) => title.satOut) };
}

/** The notes and the link targets of a piece, once every fragment has found its place. */
function notesOf(pieces: readonly Piece[], counts: Map<number, number>): Pick<LineEntry, "notes" | "ids"> {
  const all = (key: "inside" | "before" | "after") => pieces.flatMap((piece) => piece[key]);
  const notes: string[] = [];
  const [inside, before, after] = [all("inside"), all("before"), all("after")];
  if (inside.length > 0) notes.push(fragmentText("inside", inside));
  if (before.length > 0) notes.push(fragmentText("before", before));
  if (after.length > 0) notes.push(fragmentText("after", after));
  const segments = pieces.flatMap((piece) => piece.segments);
  for (const segment of segments) {
    if (segment.counting === "aborted") notes.push(stoppedNote(segment.portionNote));
    else {
      // A work in the set more than once is split, not partial: its parts make the whole song.
      const partial = partialNote(segment.extent, segment.delivery, segment.portionNote);
      if (partial && (segment.workId === null || counts.get(segment.workId) === 1)) notes.push(partial);
    }
  }
  const ids = [...before, ...segments, ...inside, ...after].map((segment) => segment.id);
  return { notes: [...new Set(notes)], ids };
}

/** A set of fragments only: each keeps its place in the line, with a note that says what it is. */
function loneFragments(rows: readonly PublicSegment[], titleOf: (segment: PublicSegment) => LineTitle): LineEntry[] {
  return rows.map((segment) => {
    const title = titleOf(segment);
    return { id: segment.id, ids: [segment.id], titles: [title], notes: [loneFragmentNote(segment.delivery)], marks: [], joinsNext: segment.joinsNext, satOut: title.satOut };
  });
}

/** Numbers the notes of every line of a show: one number per note text, in reading order. Returns the texts by number. */
export function numberNotes(lines: readonly LineEntry[][]): string[] {
  const texts: string[] = [];
  for (const entry of lines.flat()) {
    entry.marks = entry.notes.map((text) => {
      const known = texts.indexOf(text);
      if (known >= 0) return known + 1;
      texts.push(text);
      return texts.length;
    });
  }
  return texts;
}
