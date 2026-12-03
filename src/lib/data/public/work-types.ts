/**
 * The shape of a public work (a song page) and of the song list, as the public read layer returns
 * them (HSA-252). Every value is safe to show: no match spelling, no wording, no lyrics.
 */
import type { PublicCertainty, PublicDateParts, PublicMention, PublicNote, PublicWrittenAbout } from "./show-types";

/** A show named in a line: its date, its place and its address. */
export interface PublicShowLabel {
  id: number;
  slug: string | null;
  date: PublicDateParts;
  placeName: string | null;
  placeCertainty: PublicCertainty;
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
  /** The default lead singers (item 33): a name, or null for "not known", with the band it holds for. */
  singers: { id: number; name: string | null; band: string | null }[];
  defaultDelivery: string | null;
  notes: PublicNote[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: PublicOuterLink[];
  sources: PublicSourceContent[];
  versions: PublicVersion[];
  suite: PublicSuite | null;
  partOf: PublicWorkLink[];
  updatedAt: Date;
}

/** One performance on the song page: the show, the songs on each side, and the gap. */
export interface PublicPerformance {
  show: PublicShowLabel;
  /** The first counted segment of the work in the show: the link goes to it. */
  segmentId: number;
  before: { title: string; href: string | null } | null;
  after: { title: string; href: string | null } | null;
  /** Counted shows since the one before; null for the first performance. */
  gap: number | null;
}

export interface PublicPerformances {
  /** Every counted show, so the summary can give the count, the first and the last. */
  total: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** The rows of this page, in date order. */
  rows: PublicPerformance[];
  page: number;
  pages: number;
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
}

export interface PublicSongList {
  rows: PublicSongRow[];
  /** Rows that match the search and the filter, on every page. */
  total: number;
  page: number;
  pages: number;
  /** Counts over the search, before the played filter, for the filter's labels. */
  playedCount: number;
  neverPlayedCount: number;
}
