/**
 * The shape of a public place page, the place list and the place tree, as the public read layer
 * returns them (HSA-253). Every value is safe to show: no private name, no private note.
 */
import type { PublicMention, PublicNote, PublicWrittenAbout } from "./show-types";
import type { PlaceLinePart } from "@/lib/data/labels/place-line";
import type { BandView } from "@/lib/bands/band-views";
import type { RecordFilters } from "@/lib/shows/record-bars";
import type { PublicShowDate, PublicTimelineCard, ShowsOrDates } from "./card-types";
import type { PublicOuterLink, PublicShowLabel } from "./work-types";

/** A place named in a line, with the shows counted at it and inside it. */
export interface PublicPlaceLink {
  id: number;
  /** Null when the place has no page yet: the name shows as plain text. */
  slug: string | null;
  name: string;
  kind: string | null;
  /** Counted shows at this place and at every place inside it (item 80, HSA-185). */
  shows: number;
}

/** A public place named in a list row: its town or its region. */
export interface PublicPlaceRef {
  id: number;
  name: string;
  slug: string | null;
}

/** The first and the last counted show at a place and inside it (HSA-489), with their places in the show order, for a sort. */
export interface PublicPlaceSpan {
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  firstAt: number | null;
  lastAt: number | null;
}

/** One row of the flat place list: a venue, with its town and region. */
export interface PublicPlaceRow extends PublicPlaceLink, PublicPlaceSpan {
  town: PublicPlaceRef | null;
  region: PublicPlaceRef | null;
  /** The venue's other public names: the search matches them too. */
  otherNames: string[];
  /** The top public place above the venue (its country); the venue itself when none is above it. */
  rootId: number;
}

/** A name a pill of the place list picks: its value in the address, the name, and the heading of its group. */
export interface PlaceListName {
  value: string;
  label: string;
  group?: string;
  /** The venues the name leaves among the other picks (HSA-673): shown beside the name. */
  count?: number;
}

/** The whole place list, most shows first: no paging (HSA-443). */
export interface PublicPlaceList {
  rows: PublicPlaceRow[];
  total: number;
  /** The names of the four pills (HSA-673), with their counts: each finds a venue among the other picks, but the picked name is always there. */
  names: { country: PlaceListName[]; state: PlaceListName[]; town: PlaceListName[]; with: PlaceListName[] };
  /** The header's counts: the venues listed, and their towns and countries. */
  totals: { venues: number; towns: number; countries: number };
}

/**
 * One name of a place with when it was in use, worked out from the shows (item 81). A show with no
 * name of its own uses the main name.
 */
export interface PublicPlaceName {
  id: number;
  name: string;
  /** The main name (item 194): the one a show uses by default. */
  main: boolean;
  /** Counted shows at the place itself that used this name. */
  shows: number;
  /** The first and the last year of those shows; null when none has a year. */
  firstYear: number | null;
  lastYear: number | null;
  /** Public notes on this name, such as the reason for a change. */
  notes: PublicNote[];
}

/** Where a show on a place page was: the place, and the other name it used (HSA-665). */
export interface ShowPlaceHere {
  /** The place the show was at: this place, or a place inside it. */
  placeId: number;
  /**
   * The name of this place that the show used, when it is not the main name: "The Door". Null for
   * a show under the main name, and for a show at a place inside this one.
   */
  otherName: string | null;
}

/** One show in a place page's list of dates, and with its setlist (HSA-676). */
export type PlaceShowDate = PublicShowDate & ShowPlaceHere;
export type PlaceShowLine = PublicTimelineCard & ShowPlaceHere;

export interface PublicPlacePage {
  id: number;
  slug: string;
  name: string;
  kind: string | null;
  /** True for a place where shows happen (a hall, a stage, a campus, a park, a farm). */
  isVenue: boolean;
  /** The places this one is inside, from the outermost (the country) to the nearest. Public places only. */
  chain: PublicPlaceLink[];
  /** The town and region line under the name (`placeLine` without the place itself): "Town, ST". Empty for a country. */
  line: PlaceLinePart[];
  names: PublicPlaceName[];
  /** The place's page text (Markdown with wikilinks), or null (item 144). */
  pageText: string | null;
  /** Listed shows at the place itself (items 189, 224). */
  directShows: number;
  /** Listed shows at the place and at every place inside it: the rows of the shows list. */
  totalShows: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** The years of the first and the last listed show that has a year; null when none has one. */
  firstYear: number | null;
  lastYear: number | null;
  /** The venues inside this place (`showsByVenue`, HSA-676), a room's shows in its building: most shows first, then by name. Two of one name are told apart. */
  venues: PublicPlaceLink[];
  /** Every listed show at the place and inside it, in the show order. The page reads what its tab draws of them (`getPublicPlaceShows`). */
  listed: ({ showId: number } & ShowPlaceHere)[];
  notes: PublicNote[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: PublicOuterLink[];
  updatedAt: Date;
}

/** What a place page reads of its shows, for its size, tab and filters (`getPublicPlaceShows`). */
export interface PublicPlaceShows {
  /** The tab shown; null for a page with no tabs. */
  tab: BandView | null;
  list: ShowsOrDates<ShowPlaceHere>;
  /** The filter row with the address's filters; null for a page or a tab with no row. */
  filters: RecordFilters | null;
}
