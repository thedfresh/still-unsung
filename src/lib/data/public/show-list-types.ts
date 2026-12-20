import type { ShowFlags } from "@/lib/shows/show-filters";
import type { PublicTimelineCard } from "./card-types";

/** A record that a text filter matched, named and linked on the list. */
export interface ShowListMatch {
  kind: "song" | "place" | "band" | "person";
  name: string;
  /** The record's public page, or null when it has none. */
  href: string | null;
}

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
  matches: ShowListMatch[];
  /** The text filters that matched no record, by name of the filter ("song", "place", "who"). */
  unmatched: ("song" | "place" | "who")[];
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
  /** An unusual show type, in plain words: "Studio session". */
  kind: string | null;
  /** A show that did not take place as listed, in plain words: "Canceled". */
  status: string | null;
  /** The date's doubt, for "(not certain)"; null when the date is certain. */
  dateDoubt: string | null;
  band: string | null;
  /** The band's theme class, for its colour dot. */
  theme: string;
}

/** A year, month or day page (HSA-594): its shows as cards, with what the pill row compares. */
export interface PeriodShowList {
  /** The period's shows, in show order. */
  cards: PublicTimelineCard[];
  /** The facts of the period's shows, for the pill row's filters and count. */
  flags: ShowFlags[];
  /** The facts of every listed show: the Years panel's bars. */
  every: ShowFlags[];
  span: { first: number; last: number } | null;
  /** Every year with listed shows, earliest first: the year pill's ‹ ›. */
  years: number[];
}

/** The plain shows page (HSA-608): every listed show's card and facts, and the ends of the years. */
export interface EveryShowCard {
  /** Every listed show, in show order. */
  cards: PublicTimelineCard[];
  /** Their facts, for the pill row's filters, its counts and the Years panel's bars. */
  flags: ShowFlags[];
  span: { first: number; last: number } | null;
}

/** The shows page's list (HSA-591, HSA-592): every show the server filters allow, as slim rows, with what the browser filters compare. */
export interface BrowserShowList {
  rows: ShowRow[];
  flags: ShowFlags[];
  span: { first: number; last: number } | null;
  matches: ShowListMatch[];
  unmatched: ("song" | "place" | "who")[];
}
