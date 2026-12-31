/**
 * The shape of a public work (a song page) and of the song list, as the public read layer returns
 * them (HSA-252). Every value is safe to show: no match spelling, no wording, no lyrics.
 */
import type { PlayMark } from "@/lib/counting";
import type { ShowFlags } from "@/lib/shows/show-filters";
import type { PublicTimelineCard } from "./card-types";
import type { PlaceLinePart } from "@/lib/data/labels/place-line";
import type { PublicCertainty, PublicDateParts, PublicMention, PublicNote, PublicWrittenAbout } from "./show-types";

/** A show named in a line: its date, its place and its address. */
export interface PublicShowLabel {
  id: number;
  slug: string | null;
  date: PublicDateParts;
  placeName: string | null;
  /** "Venue, Town, ST" (`placeLine`): the name used, then the public places above it. Empty when the place is not public. */
  placeLine: PlaceLinePart[];
  placeCertainty: PublicCertainty;
  /** The label beside the date (`timeText`): "Early"; null when the show has none. Never a clock time. */
  timeText: string | null;
}

/** A work named and linked from another work's page (a suite and its parts). */
export interface PublicWorkLink {
  id: number;
  /** Null when the work is not public: the page says "Title not public". */
  title: string | null;
  slug: string | null;
}

/** One credit (item 67): as credited (what a release prints) or attributed (what is known). */
export interface PublicCredit {
  id: number;
  kind: "AS_CREDITED" | "ATTRIBUTED";
  role: string;
  name: string;
  certainty: PublicCertainty;
  /** The credit covers one passage of the work only (item 123). */
  partOnly: boolean;
}

export interface PublicVariant {
  id: number;
  name: string;
  firstKnownFrom: string | null;
}

/** A version of the words or of the tune, by name and source. Never its wording (item 88). */
export interface PublicVersion {
  id: number;
  name: string;
  of: "WORDS" | "TUNE";
  /** The work's usual version, the one the setlists assume. */
  usual: boolean;
  date: PublicDateParts;
  firstKnownFrom: string | null;
  firstKnownFromCertainty: PublicCertainty;
  /** The public sources that carry this version (an album, a book). */
  sources: string[];
  variants: PublicVariant[];
}

/** A source that carries the work: an album track, a book's page. */
export interface PublicSourceContent {
  id: number;
  title: string;
  kind: string | null;
  date: PublicDateParts;
  /** The place in the source: a track, a page. */
  place: string | null;
}

export interface PublicOuterLink {
  label: string;
  url: string;
  /** A link that says what the work is (an encyclopedia page), for `sameAs`. */
  identifies: boolean;
  /** A page to read the work's words on (Whitegum, item 121): the song page shows it under the title. */
  forReading: boolean;
}

/** A suite (item 35, 143): its official order, and the works also part of it at times. */
export interface PublicSuite {
  parts: PublicWorkLink[];
  alsoAtTimes: { work: PublicWorkLink; certainty: PublicCertainty; date: PublicDateParts }[];
}

export interface PublicWorkPage {
  id: number;
  slug: string;
  title: string;
  /** Only the other names switched on to show (item 142, `getPublicWork`). */
  alsoKnownAs: string[];
  kind: string;
  workingTitle: boolean;
  traditional: boolean;
  /** Written: the date as far as it is known. */
  written: PublicDateParts;
  writtenFor: { name: string; certainty: PublicCertainty } | null;
  credits: PublicCredit[];
  /** The default lead singers (items 33, 121): a name, or null for "not known". */
  singers: { id: number; name: string | null }[];
  defaultDelivery: string | null;
  notes: PublicNote[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: PublicOuterLink[];
  sources: PublicSourceContent[];
  versions: PublicVersion[];
  suite: PublicSuite | null;
  partOf: PublicWorkLink[];
  /** The record's page text (Markdown with wikilinks), or null (item 144). */
  pageText: string | null;
  updatedAt: Date;
}

/** One performance on the song page: the show, the songs on each side, and the gap. */
export interface PublicPerformance {
  show: PublicShowLabel;
  /** The first counted segment of the work in the show: the link goes to it. */
  segmentId: number;
  before: { title: string; href: string | null } | null;
  after: { title: string; href: string | null } | null;
  /** Counted shows since the one before; null for the first performance and for a heard row. */
  gap: number | null;
  /**
   * "played", or the word for a row that does not count: fragment, aborted, soundcheck, quote, or
   * the show type of a show whose type does not count, in lower case ("studio session", item 189).
   */
  kind: string;
  /** The show's type when it is not the usual one ("Studio Session"), for the words after the band; else null. */
  showKind: string | null;
  /** The show has a public recording: the headphones mark beside the date. */
  hasRecording: boolean;
  /** Only, first or final: the counting module's `playMark`. Null for any other row. */
  mark: PlayMark;
  /** The band of the set the row is in (`bandOfSet`): its name and page. Null when no public band. */
  band: { name: string; slug: string | null } | null;
  /** The show's own band (not the set's), for the row's colour: null when the show has no public band. */
  showBand: { slug: string | null; isHunterBand: boolean } | null;
  /** The name of the set the row is in ("Set 1", "Encore"). */
  set: string | null;
}

export interface PublicPerformances {
  /** Every counted show, so the summary can give the count, the first and the last. */
  total: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** The longest gap between two plays (the counting module's `longestGap`), the show it starts after and the show that ends it. */
  longestGap: { gap: number; from: PublicShowLabel; show: PublicShowLabel } | null;
  /** Every instance, counted or not, in the show order. */
  rows: PublicPerformance[];
  /** Each show with a row, once, in the show order, as show cards with their facts: the list of dates and the full setlists (HSA-677). */
  shows: { rows: PublicTimelineCard[]; flags: ShowFlags[]; span: { first: number; last: number } | null };
}

/** One row of the song list. */
export interface PublicSongRow {
  id: number;
  title: string;
  slug: string | null;
  plays: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** The places of the first and the last show in the show index: for the sort only, never shown. */
  firstPosition: number | null;
  lastPosition: number | null;
  /**
   * The "Written by" column (`writtenBy`): the writers' names, words first, each with its doubt,
   * and the same as one text for the sort ("Hunter/Garcia"). Empty when no credit says.
   */
  writtenBy: { text: string; names: { label: string; doubt: string | null }[] };
  /** The other names switched on to show: the search matches them too. */
  otherNames: string[];
  /**
   * How a song with no counted play was heard ("fragment", "quote", "studio session"…), its first
   * and last then those shows (HSA-581). Empty for a song with a counted play.
   */
  heardOnly: string[];
}

/** The whole song list, in title order: no paging (HSA-443). */
export interface PublicSongList {
  rows: PublicSongRow[];
  total: number;
  names: SongListNames;
  /**
   * With a name picked, the header's facts of the plays that pass (HSA-673): the shows with a
   * counted play and their years. Null with no name picked: the header gives the archive's.
   */
  picked: { setlists: number; span: { first: number; last: number } | null } | null;
}

/** A name a pill of the song list picks: its value in the address, the name, and the heading of its group. */
export interface SongListName {
  value: string;
  label: string;
  group?: string;
  /** The songs the name leaves among the other picks (HSA-673): shown beside the name. */
  count?: number;
}

/** The names of the song list's three pills: who wrote a song, who sang it, and the bands and people it was played with. */
export interface SongListNames {
  wrote: SongListName[];
  sang: SongListName[];
  with: SongListName[];
}
