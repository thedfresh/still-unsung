/**
 * The Performance notes of the Compact view (HSA-382): one entry per person who sang a song or
 * played as a guest, built from the same public rows as the setlist, never a second read.
 *
 * - Who sang comes from `singersOfItem`, the one decision the setlist's title colour reads too.
 *   Hunter never gets an entry: his songs are the plain titles.
 * - A guest is a lineup line with the role "guest": of the show, of a set ("Played in") or of one
 *   song ("Played on"). A member gets an entry only when they sang.
 * - The part (member or guest), its certainty and the instruments come from the person's lineup
 *   lines: a member of the show wins over a guest line.
 * - Entries are in the order the person first appears in the setlist; a show guest with no song
 *   comes last, in lineup order. Each list of songs is in setlist order.
 * - Fragments and aborted songs are listed apart: they are not counted as songs (the counting
 *   module's marks). Songs sung by a singer who is not named are listed apart too, so a coloured
 *   title always has an explanation.
 * - Songs Hunter sat out inside a set he played (item 153) are listed apart, so a grey title
 *   always has an explanation too.
 *
 * Pure: no database, no React.
 */
import type { PublicCertainty, PublicLineupLine, PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { setLabelOf } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { setAbsenceSaid, titleOf } from "@/lib/shows/setlist";
import { singersOfItem } from "@/lib/shows/singers";

export interface NoteSong {
  id: number;
  title: string;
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
  playedOn: NoteSong[];
  /** The labels of the sets the person played in as a guest of the whole set. */
  playedIn: string[];
}

export interface PerformanceNotes {
  people: PerformanceNote[];
  /** True when some title is in the singer colour: the notes then explain the colour. */
  anyOtherSinger: boolean;
  /** The fragments, teases and aborted songs, in setlist order: none is counted as a song. */
  fragments: NoteSong[];
  /** The songs sung by a singer who is not named, in setlist order. */
  unnamedSung: NoteSong[];
  /** The songs Hunter sat out inside a set he played (item 153), in setlist order. A set he sat out says so itself. */
  satOut: NoteSong[];
}

/** The lists `walkSet` fills. */
interface Found {
  fragments: NoteSong[];
  unnamedSung: NoteSong[];
  satOut: NoteSong[];
}

interface Person {
  name: string | null;
  personSlug?: string | null;
  isHunter?: boolean;
}

/** One person, the same in a vocal entry and a lineup line: the slug, else the name. Null for no public name. */
function keyOf(person: Person): string | null {
  if (!person.name) return null;
  return person.personSlug ? `slug:${person.personSlug}` : `name:${person.name}`;
}

function songOf(segment: PublicSegment): NoteSong {
  return { id: segment.id, title: titleOf(segment), href: publicHref("Work", segment.workSlug), fragment: segment.counting === "fragment", aborted: segment.counting === "aborted" };
}

class Notes {
  readonly byKey = new Map<string, PerformanceNote>();

  /** The entry of a person, made on first sight. Null for Hunter and for a person with no public name. */
  entry(person: Person): PerformanceNote | null {
    const key = keyOf(person);
    if (key === null || person.isHunter) return null;
    let note = this.byKey.get(key);
    if (!note) {
      note = { key, name: person.name!, personSlug: person.personSlug ?? null, instruments: [], role: null, certainty: "CONFIRMED", sang: [], playedOn: [], playedIn: [] };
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

function isGuest(line: PublicLineupLine): boolean {
  return line.role === "guest";
}

/** Walks one set in order: its guests first, then each song's singers and guests. */
function walkSet(set: PublicSet, notes: Notes, found: Found): boolean {
  let anyOther = false;
  for (const line of set.lineup.filter(isGuest)) {
    const note = notes.entry(line);
    if (note && !note.playedIn.includes(setLabelOf(set.label))) note.playedIn.push(setLabelOf(set.label));
  }
  for (const segment of set.segments) {
    if (isTalk(segment)) continue;
    const song = songOf(segment);
    if (song.fragment || song.aborted) found.fragments.push(song);
    // A set the lineup line already says he sat out needs no list; a set only a private entry says it of lists every song.
    if (set.hunterSatOut ? !setAbsenceSaid(set) : segment.hunterSatOut) addSong(found.satOut, song);
    const singers = singersOfItem(segment);
    anyOther ||= singers.byOther;
    if (singers.people.some((singer) => !singer.isHunter && singer.name === null)) addSong(found.unnamedSung, song);
    for (const singer of singers.people) {
      const note = notes.entry(singer);
      if (note) addSong(note.sang, song);
    }
    for (const line of segment.lineup.filter(isGuest)) {
      const note = notes.entry(line);
      if (note) addSong(note.playedOn, song);
    }
  }
  return anyOther;
}

/** The Performance notes of a show: its sets in order, and the show's lineup (`PublicShow.lineup`). */
export function buildPerformanceNotes(sets: readonly PublicSet[], lineup: readonly PublicLineupLine[]): PerformanceNotes {
  const notes = new Notes();
  const found: Found = { fragments: [], unnamedSung: [], satOut: [] };
  let anyOtherSinger = false;
  for (const set of sets) anyOtherSinger = walkSet(set, notes, found) || anyOtherSinger;
  for (const line of lineup.filter(isGuest)) notes.entry(line);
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
  return notes.people.length > 0 || notes.fragments.length > 0 || notes.anyOtherSinger || notes.satOut.length > 0;
}
