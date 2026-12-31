import type { LinkFilters } from "@/lib/shows/link-filters";
import type { ShowFlags } from "@/lib/shows/show-filters";
import type { PublicTimelineCard } from "./card-types";

/** One band-group chip: one of the six groups. */
export interface BandChip {
  /** The value in the address: the group's key, such as `dinosaurs`. */
  value: string;
  label: string;
  /** The shows the chip lists under every other filter. */
  count: number;
  chosen: boolean;
}

/** The shows index: the years with their counts, and the six group chips. */
export interface PublicShowIndex {
  years: { year: number; count: number }[];
  /** The counted shows under the chosen groups. */
  total: number;
  /** The counted shows with a year: what the bars in `years` add up to. `total` also counts undated shows. */
  datedTotal: number;
  /** Every counted show under the chosen groups, in date order: no paging. */
  cards: PublicTimelineCard[];
  chips: BandChip[];
  /** All counted shows, under every group. */
  allBands: number;
}

export interface PublicShowList {
  /** The shows that pass every filter. */
  total: number;
  /** The shows that pass, as cards, in show order: every one, or the first `cards` of the options. */
  cards: PublicTimelineCard[];
  /** Every year with its count of shows under the band choice, whatever the date filter: the year strip. */
  years: { year: number; count: number }[];
  /** The first and last year of every listed show, before any filter: the ends of the Years panel. */
  span: { first: number; last: number } | null;
  chips: BandChip[];
  /** The shows under every filter but the chips: the "All bands" count. */
  allBands: number;
  /** The query's filters that name a record, and what they name. */
  links: LinkFilters;
}

/**
 * One show as a slim row of the shows page (HSA-592): enough to draw the row, nothing more. Its
 * words are worked out on the server; the recording mark and the setlist come from its flags.
 */
export interface ShowRow {
  id: number;
  /** The show's page, or null for a show with no page. */
  href: string | null;
  /** The date, yyyy-mm-dd as in every grid; null when not known. */
  date: string | null;
  /** A second show's time: "early", "late". */
  time: string | null;
  place: string;
  /** The page of the show's place, which the whole place line links to (`placeLineHref`); null when it has none. */
  placeHref: string | null;
  /** The place's doubt, for the "?" mark after the venue (the first part of `place`). Left out when the place is certain. */
  placeDoubt?: { venue: string; words: string };
  /** An unusual show type, in plain words: "Studio session". */
  kind: string | null;
  /** A show that did not take place as listed, in plain words: "Canceled". */
  status: string | null;
  /** The date's doubt, for the "?" mark; null when the date is certain. */
  dateDoubt: string | null;
  band: string | null;
  /** The band's theme class, for the colour of the row's recording mark. */
  theme: string;
}

/** The show list of an address (HSA-608, HSA-674): the shows the server loads, as cards with their facts. */
export interface ShowCardList {
  /** The shows that the server's filters leave, in show order: every listed show with none set. */
  cards: PublicTimelineCard[];
  /** Their facts, for the pill row's filters and its counts. */
  flags: ShowFlags[];
  /** The first and last year of every show the list may hold, whatever the filters. */
  span: { first: number; last: number } | null;
  /** Every show the list may hold: the "811" of "8 of 811 shows". */
  total: number;
  /** The server's filters of the address, with the names they pick. */
  links: LinkFilters;
}
