/**
 * The line of one set in the Complete view (HSA-491, a working draft of the rules, user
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
 * - **Partial** is a mark on the title (`partial`, HSA-638) only when the work is in the set once: a
 *   song split in a set is read as the whole song. Which part it was is in the Verbose view. An
 *   aborted song keeps its place, with a note.
 * - **Reported from someone's memory** (item 202: "played" is probable) is a mark on the title
 *   (`fromMemory`), when every part of the piece is known only so.
 * - A set of fragments only keeps them in the line, each with a note, so the set does not vanish.
 *
 * - **A song's other notes for the line** (`extraNotes`: the tune, a doubt that it was played, its
 *   guests, a member who sat out, its own public notes) join the same numbered notes. A song's
 *   lineup note names everyone on it, so two songs with the same guests share one note.
 * - **A tape cut** (HSA-569): a cut at the start or end of a segment marks the place on the line
 *   where songs may be missing: before a piece, or after the last one (`cutBefore`, `cutAfter`).
 *   A cut that falls inside one piece (between two parts of a split song) and a gap inside a song
 *   get no mark.
 *
 * `numberNotes` gives each note one number in the whole show.
 */
import type { PublicSegment } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { runs } from "@/lib/data/setlist/runs";
import { medleyOf } from "@/lib/data/setlist/standard-medleys";
import { publicHref } from "@/lib/record-links";
import { isPartial } from "@/lib/counting/extent";
import { fragmentNote, loneFragmentNote, stoppedNote, type FragmentPlace } from "@/lib/data/wording";
import type { ItemSingers } from "@/lib/shows/singers";

/** One title of a line piece: two for a standard medley. The line holds titles only: other facts are notes. */
export interface LineTitle {
  id: number;
  title: string;
  /** The doubt that it is this song, for the "?" mark; left out when it is certain. */
  doubt?: string;
  /** The song page of the work, when the work is public and has a slug. */
  href: string | null;
  singers: ItemSingers;
  /** Hunter sat out this song, or its set (item 153). */
  satOut: boolean;
  /** Set when his absence from the song is only probable (`probablySatOut`). */
  probably?: true;
  /** Known only from someone's memory: the title is in italics (item 202). */
  fromMemory: boolean;
  /** Only part of the song was performed: the title has the † mark (item 203). */
  partial: boolean;
}

/** A title before the line knows its marks. */
export type PlainTitle = Omit<LineTitle, "fromMemory" | "partial">;

/** A note of the line: plain words, or a song's own public note in Markdown. */
export interface LineNote {
  text: string;
  markdown: boolean;
  /** The works a plain note names, in the order of the text, each with its page (HSA-574). */
  links?: NoteLink[];
}

/** A work named in a plain note, and its public page. */
export interface NoteLink {
  title: string;
  href: string;
}

/** One piece of a plain note: words, or a work's title with its page. */
export type NotePart = string | NoteLink;

/**
 * A plain note split at the works it names, in order, so each title can be a link (HSA-574). A
 * title that is not found after the one before it stays words.
 */
export function noteParts(note: LineNote): NotePart[] {
  const parts: NotePart[] = [];
  let at = 0;
  for (const link of note.links ?? []) {
    const found = note.text.indexOf(link.title, at);
    if (found < 0) continue;
    if (found > at) parts.push(note.text.slice(at, found));
    parts.push(link);
    at = found + link.title.length;
  }
  if (at < note.text.length) parts.push(note.text.slice(at));
  return parts;
}

/** One piece of the Complete line. */
export interface LineEntry {
  /** The first segment of the piece. */
  id: number;
  titles: LineTitle[];
  /** The notes of the piece, in reading order. */
  notes: LineNote[];
  /** The note numbers of the piece (`numberNotes`), lowest first. */
  marks: number[];
  joinsNext: boolean;
  satOut: boolean;
  /** Set when his absence is only probable for some title of the piece. */
  probably?: true;
  /** The recording is cut just before this piece: songs may be missing there. */
  cutBefore: boolean;
  /** The recording is cut just after this piece. Set on the line's last piece only; elsewhere the next piece's `cutBefore` says it. */
  cutAfter: boolean;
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
    const slugs = end > at ? new Set(pieces.slice(at, end + 1).map((piece) => piece.segments[0].workSlug)) : null;
    if (medley && slugs && medley.slugs.every((slug) => slugs.has(slug))) {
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

/** A fragment note, with a link to each named work that has a public page. */
function fragmentText(place: FragmentPlace, fragments: readonly PublicSegment[]): LineNote {
  const text = fragmentNote(place, fragments.map((fragment) => fragment.workTitle ?? "an unknown song"), sharedDelivery(fragments));
  const links = new Map<string, NoteLink>();
  for (const fragment of fragments) {
    const href = publicHref("Work", fragment.workSlug);
    if (fragment.workTitle && href && !links.has(fragment.workTitle)) links.set(fragment.workTitle, { title: fragment.workTitle, href });
  }
  return links.size > 0 ? { text, markdown: false, links: [...links.values()] } : plain(text);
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
export function setLine(segments: readonly PublicSegment[], titleOf: (segment: PublicSegment) => PlainTitle, extraNotes: (segment: PublicSegment) => LineNote[] = () => []): LineEntry[] {
  const rows = withoutTalk(segments);
  const counts = workCounts(rows);
  const pieces = runs(rows).map(piecesOf);
  if (pieces.every((run) => run.pieces.length === 0)) return loneFragments(rows, segments, titleOf, extraNotes);
  const built: Built[][] = pieces.map((run) => joinMedleys(run.pieces).map((group) => ({ pieces: group, entry: entryOf(group, titleOf, counts) })));
  // A run of fragments only: on the first piece of the next run, else on the last piece before it.
  pieces.forEach((run, at) => {
    if (run.loose.length === 0) return;
    const next = built.slice(at + 1).find((line) => line.length > 0)?.[0];
    if (next) next.pieces[0].before.unshift(...run.loose);
    else built.slice(0, at).reverse().find((line) => line.length > 0)?.at(-1)?.pieces.at(-1)?.after.push(...run.loose);
  });
  // Each entry is new (`entryOf`): its notes and its join are set in place, not on a copy (HSA-630).
  const entries = built.flatMap((line) =>
    line.map(({ pieces, entry }, at): LineEntry => {
      entry.notes = notesOf(pieces, extraNotes);
      entry.joinsNext = at < line.length - 1;
      return entry;
    }),
  );
  return markCuts(entries, () => built.flat().map(({ pieces }) => pieces.flatMap((piece) => piece.segments)), segments);
}

/**
 * The places where the recording is cut at a segment's start or end, by index in the set: place
 * `p` is just before segment `p`; the set's length is the place after its last segment.
 */
function cutPlaces(segments: readonly PublicSegment[]): number[] {
  const places = new Set<number>();
  segments.forEach((segment, at) => {
    if (segment.cutAtStart) places.add(at);
    if (segment.cutAtEnd) places.add(at + 1);
  });
  return [...places];
}

/**
 * Puts each tape cut on the line (HSA-569). `spansOf` gives the segments of each entry, worked out
 * only when the set has a cut (HSA-630). A cut at or before the first entry's start marks the
 * start of the line; one after the last entry's end marks its end; one between two entries marks
 * the second. A cut inside one entry gets no mark.
 */
function markCuts(entries: LineEntry[], spansOf: () => readonly (readonly PublicSegment[])[], segments: readonly PublicSegment[]): LineEntry[] {
  const places = cutPlaces(segments);
  if (entries.length === 0 || places.length === 0) return entries;
  const index = new Map(segments.map((segment, at) => [segment.id, at]));
  const bounds = spansOf().map((span) => {
    const at = span.map((segment) => index.get(segment.id) ?? 0);
    return { start: Math.min(...at), end: Math.max(...at) };
  });
  const last = entries.length - 1;
  for (const place of places) {
    if (place > bounds[last].end) {
      entries[last].cutAfter = true;
      continue;
    }
    const next = bounds.findIndex((bound) => place <= bound.start);
    if (next === 0 || (next > 0 && place > bounds[next - 1].end)) entries[next].cutBefore = true;
  }
  return entries;
}

/**
 * A title with its marks, from the segments of its piece that are its work. A work in the set more
 * than once is split, not partial: its parts make the whole song.
 */
function markedTitle(first: PublicSegment, segments: readonly PublicSegment[], counts: Map<number, number>, titleOf: (segment: PublicSegment) => PlainTitle): LineTitle {
  const once = first.workId === null || counts.get(first.workId) === 1;
  const fromMemory = segments.every((segment) => segment.workId !== first.workId || isFromMemory(segment));
  return { ...titleOf(first), fromMemory, partial: once && isPartial(first.extent) };
}

/** We know that the song was played only from someone's account (item 202). */
export function isFromMemory(segment: Pick<PublicSegment, "playedCertainty">): boolean {
  return segment.playedCertainty === "PROBABLE";
}

/**
 * Hunter's absence from the song is marked "probable" on its public lineup line: the page then says
 * "probably" (user, 2026-12-30). With no public line, the page says the absence with no doubt.
 */
export function probablySatOut(segment: PublicSegment): boolean {
  return segment.hunterSatOut && segment.lineup.some((line) => line.isHunter && line.role === "absent" && line.certainty === "PROBABLE");
}

/** Whether Hunter sat out a title. A set he sat out says it with no doubt. */
export function titleAbsence(segment: PublicSegment, setSatOut: boolean): Pick<PlainTitle, "satOut" | "probably"> {
  return !setSatOut && probablySatOut(segment) ? { satOut: true, probably: true } : { satOut: setSatOut || segment.hunterSatOut };
}

/** Hunter sat out a piece when he sat out each title, and only probably when one of them is in doubt. */
function absenceOf(titles: readonly LineTitle[]): Pick<LineEntry, "satOut" | "probably"> {
  const satOut = titles.every((title) => title.satOut);
  return satOut && titles.some((title) => title.probably) ? { satOut, probably: true } : { satOut };
}

function entryOf(pieces: readonly Piece[], titleOf: (segment: PublicSegment) => PlainTitle, counts: Map<number, number>): LineEntry {
  // Most entries are one piece: its own list, not a copy (HSA-630).
  const segments = pieces.length === 1 ? pieces[0].segments : pieces.flatMap((piece) => piece.segments);
  const medley = pieces.length > 1 ? medleyOf(segments[0].workSlug) : null;
  const firsts = medley ? medley.slugs.map((slug) => segments.find((segment) => segment.workSlug === slug)!) : [segments[0]];
  const titles = firsts.map((first) => markedTitle(first, segments, counts, titleOf));
  return { id: segments[0].id, titles, notes: [], marks: [], joinsNext: false, ...absenceOf(titles), cutBefore: false, cutAfter: false };
}

const plain = (text: string): LineNote => ({ text, markdown: false });
const noteKey = (note: LineNote): string => `${note.markdown ? "md" : "text"}:${note.text}`;

/** Each note once, in order. */
function unique(notes: LineNote[]): LineNote[] {
  // Most pieces have no note or one: nothing to compare (HSA-630).
  if (notes.length < 2) return notes;
  const seen = new Set<string>();
  return notes.filter((note) => {
    const key = noteKey(note);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The notes of a piece, once every fragment has found its place. One pass over the pieces (HSA-630). */
function notesOf(pieces: readonly Piece[], extraNotes: (segment: PublicSegment) => LineNote[]): LineNote[] {
  const inside: PublicSegment[] = [];
  const before: PublicSegment[] = [];
  const after: PublicSegment[] = [];
  for (const piece of pieces) {
    inside.push(...piece.inside);
    before.push(...piece.before);
    after.push(...piece.after);
  }
  const notes: LineNote[] = [];
  if (inside.length > 0) notes.push(fragmentText("inside", inside));
  if (before.length > 0) notes.push(fragmentText("before", before));
  if (after.length > 0) notes.push(fragmentText("after", after));
  for (const piece of pieces) {
    for (const segment of piece.segments) {
      if (segment.counting === "aborted") notes.push(plain(stoppedNote(segment.portionNote)));
      notes.push(...extraNotes(segment));
    }
  }
  return unique(notes);
}

/** A set of fragments only: each keeps its place in the line, with a note that says what it is. */
function loneFragments(
  rows: readonly PublicSegment[],
  segments: readonly PublicSegment[],
  titleOf: (segment: PublicSegment) => PlainTitle,
  extraNotes: (segment: PublicSegment) => LineNote[],
): LineEntry[] {
  const entries = rows.map((segment): LineEntry => {
    const title: LineTitle = { ...titleOf(segment), fromMemory: isFromMemory(segment), partial: false };
    const notes = [plain(loneFragmentNote(segment.delivery)), ...extraNotes(segment)];
    return { id: segment.id, titles: [title], notes, marks: [], joinsNext: segment.joinsNext, ...absenceOf([title]), cutBefore: false, cutAfter: false };
  });
  return markCuts(entries, () => rows.map((row) => [row]), segments);
}

/** Numbers the notes of every line of a show: one number per note, in reading order. Returns the notes by number. */
export function numberNotes(lines: readonly LineEntry[][]): LineNote[] {
  const known: LineNote[] = [];
  const keys: string[] = [];
  for (const entry of lines.flat()) {
    entry.marks = entry.notes.map((note) => {
      const at = keys.indexOf(noteKey(note));
      if (at >= 0) return at + 1;
      keys.push(noteKey(note));
      known.push(note);
      return known.length;
    });
    entry.marks.sort((a, b) => a - b);
  }
  return known;
}
