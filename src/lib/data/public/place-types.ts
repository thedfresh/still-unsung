/**
 * The shape of a public place page, the place list and the place tree, as the public read layer
 * returns them (HSA-253). Every value is safe to show: no private name, no private note.
 */
import type { PublicMention, PublicNote, PublicWrittenAbout } from "./show-types";
import type { PlaceLinePart } from "@/lib/data/labels/place-line";
import type { PublicShowCard } from "./card-types";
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
  /** The top public place above the venue (its country): the browse group it belongs to. Null when none. */
  rootId: number;
}

/** A top place of the tree (a country) in the browse list, with its span for the sort. */
export interface PublicPlaceRoot extends PublicPlaceLink {
  firstAt: number | null;
  lastAt: number | null;
}

/** The whole place list, most shows first: no paging (HSA-443). */
export interface PublicPlaceList {
  rows: PublicPlaceRow[];
  total: number;
  /** The top places (countries) with a counted show, most shows first. */
  roots: PublicPlaceRoot[];
  /** The counts of the totals line: venues, towns and countries with a counted show. */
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
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** Public notes on this name, such as the reason for a change. */
  notes: PublicNote[];
}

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
  /** Counted shows at the place itself. */
  directShows: number;
  /** Counted shows at the place and at every place inside it. */
  totalShows: number;
  /** Listed shows there (item 189): the counted ones and the studio sessions and interviews. The rows of the shows list. */
  listedShows: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** The number of venues in a town (its places inside that have shows); 0 for any other place. */
  venueCount: number;
  /** The places directly inside this one, each with its own count. */
  children: PublicPlaceLink[];
  /** One page of shows as show cards (`getShowCards`, as the year list): the band, the place line, the song count. */
  shows: { rows: PublicShowCard[]; page: number; pages: number };
  notes: PublicNote[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: PublicOuterLink[];
  updatedAt: Date;
}
