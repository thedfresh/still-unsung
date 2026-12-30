/**
 * Who sang what, for the Complete view's On stage section (HSA-382, HSA-568): one entry per
 * person who sang a song, built from the same public rows as the setlist, never a second read.
 * On stage puts each entry's songs on the person's lineup line, so no person is listed twice.
 *
 * - Who sang comes from `singersOfItem`, the one decision the setlist's title colour reads too.
 *   Hunter never gets an entry: his songs are the plain titles.
 * - A guest who only played gets no entry here: Who played names every guest, with where they
 *   played (HSA-418). A person gets an entry only when they sang.
 * - The part (member or guest), its certainty and the instruments come from the person's lineup
 *   lines: a member of the show wins over a guest line.
 * - Entries are in the order the person first appears in the setlist. Each list of songs is in
 *   setlist order.
 * - Fragments and aborted songs are not listed here: the setlist's numbered notes say what each
 *   was (HSA-491). Songs sung by a singer who is not named are listed apart, so a coloured title
 *   always has an explanation.
 * - Songs Hunter sat out inside a set he played (item 153) are listed apart, so a grey title
 *   always has an explanation too.
 *
 * Pure: no database, no React.
 */
import type { PublicCertainty, PublicLineupLine, PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { publicHref } from "@/lib/record-links";
import { setAbsenceSaid, markedTitleOf } from "@/lib/shows/setlist";
import { probablySatOut } from "@/lib/shows/setlist-line";
import { singersOfItem } from "@/lib/shows/singers";

export interface NoteSong {
  id: number;
  title: string;
  /** The doubt that it is this song, for the "?" mark; left out when it is certain. */
  doubt?: string;
  href: string | null;
  /** A fragment or tease: it reads "fragment of X". */
  fragment: boolean;
  /** An aborted song: started, then stopped. */
  aborted: boolean;
}

export interface PerformanceNote {
  key: string;
  name: string;
  personSlug: string | null;
  instruments: string[];
  /** Null when no lineup line names the person: a singer with a vocal entry only. */
  role: "member" | "guest" | null;
  certainty: PublicCertainty;
  sang: NoteSong[];
}

export interface PerformanceNotes {
  people: PerformanceNote[];
  /** True when some title is in the singer colour: the notes then explain the colour. */
  anyOtherSinger: boolean;
  /** The songs sung by a singer who is not named, in setlist order. */
  unnamedSung: NoteSong[];
  /** The songs Hunter sat out inside a set he played (item 153), in setlist order. A set he sat out says so itself. */
  satOut: NoteSong[];
  /** The songs he probably sat out (`probablySatOut`), kept apart so that the doubt stays with them. */
  probablySatOut: NoteSong[];
}

/** The lists `walkSet` fills. */
interface Found {
  unnamedSung: NoteSong[];
  satOut: NoteSong[];
  probablySatOut: NoteSong[];
}

interface Person {
  name: string | null;
  personSlug?: string | null;
  isHunter?: boolean;
}

/**
 * One person, the same in a vocal entry and a lineup line: the slug, else the name. Null for no
 * public name. On stage (HSA-568) matches a lineup line to its singer's entry by it.
 */
export function keyOf(person: Person): string | null {
  if (!person.name) return null;
  return person.personSlug ? `slug:${person.personSlug}` : `name:${person.name}`;
}

function songOf(segment: PublicSegment): NoteSong {
  return { id: segment.id, ...markedTitleOf(segment), href: publicHref("Work", segment.workSlug), fragment: segment.counting === "fragment", aborted: segment.counting === "aborted" };
}

class Notes {
  readonly byKey = new Map<string, PerformanceNote>();

  /** The entry of a person, made on first sight. Null for Hunter and for a person with no public name. */
  entry(person: Person): PerformanceNote | null {
    const key = keyOf(person);
    if (key === null || person.isHunter) return null;
    let note = this.byKey.get(key);
    if (!note) {
      note = { key, name: person.name!, personSlug: person.personSlug ?? null, instruments: [], role: null, certainty: "CONFIRMED", sang: [] };
      this.byKey.set(key, note);
    }
    return note;
  }

  /** Adds what a lineup line says: its instruments, and its part unless the person is already a member. */
  learn(note: PerformanceNote, line: PublicLineupLine): void {
    for (const instrument of line.instruments) if (!note.instruments.includes(instrument)) note.instruments.push(instrument);
    if (line.role === "absent" || note.role === "member") return;
    if (note.role === null || line.role === "member") {
      note.role = line.role;
      note.certainty = line.certainty;
    }
  }
}

function addSong(list: NoteSong[], song: NoteSong): void {
  if (!list.some((known) => known.id === song.id)) list.push(song);
}

/** Walks one set in order: each song's singers. */
function walkSet(set: PublicSet, notes: Notes, found: Found): boolean {
  let anyOther = false;
  for (const segment of set.segments) {
    if (isTalk(segment)) continue;
    const song = songOf(segment);
    // A set the lineup line already says he sat out needs no list; a set only a private entry says it of lists every song.
    if (set.hunterSatOut ? !setAbsenceSaid(set) : segment.hunterSatOut) addSong(!set.hunterSatOut && probablySatOut(segment) ? found.probablySatOut : found.satOut, song);
    const singers = singersOfItem(segment);
    anyOther ||= singers.byOther;
    if (singers.people.some((singer) => !singer.isHunter && singer.name === null)) addSong(found.unnamedSung, song);
    for (const singer of singers.people) {
      const note = notes.entry(singer);
      if (note) addSong(note.sang, song);
    }
  }
  return anyOther;
}

/** The Performance notes of a show: its sets in order, and the show's lineup (`PublicShow.lineup`). */
export function buildPerformanceNotes(sets: readonly PublicSet[], lineup: readonly PublicLineupLine[]): PerformanceNotes {
  const notes = new Notes();
  const found: Found = { unnamedSung: [], satOut: [], probablySatOut: [] };
  let anyOtherSinger = false;
  for (const set of sets) anyOtherSinger = walkSet(set, notes, found) || anyOtherSinger;
  // What the lineup lines say about each person: the show's, then each set's, then each song's.
  const lines = [...lineup, ...sets.flatMap((set) => [...set.lineup, ...set.segments.flatMap((segment) => segment.lineup)])];
  for (const line of lines) {
    const key = keyOf(line);
    const note = key === null ? undefined : notes.byKey.get(key);
    if (note) notes.learn(note, line);
  }
  return { people: [...notes.byKey.values()], anyOtherSinger, ...found };
}

/** Has the show anything to put under Performance notes? A coloured title always has its line. */
export function hasPerformanceNotes(notes: PerformanceNotes): boolean {
  return notes.people.length > 0 || notes.anyOtherSinger || notes.satOut.length > 0 || notes.probablySatOut.length > 0;
}
