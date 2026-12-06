import type { PlaceLinePart } from "@/lib/data/labels/place-line";
import type { ShowBill } from "@/lib/bills/lines";
import type { CompactSetlist } from "@/lib/data/setlist/compact";
import type { SongCount } from "@/lib/data/setlist/numbers";
import type { PublicCertainty, PublicDateParts, PublicShow } from "./show-types";

/** One show in a list: the show card (A2.1, A2.7), with its compact setlist. */
export interface PublicShowCard {
  id: number;
  slug: string | null;
  date: PublicDateParts;
  /** The time as the page prints it (`timeText`): "8 PM" when confirmed, else the label ("Early"). */
  timeText: string | null;
  placeName: string | null;
  /** "Venue, Town, ST" (`placeLine`): the name used, then the public places above it. Empty when the place is not public. */
  placeLine: PlaceLinePart[];
  /** The place page, when the place is public and has a slug. */
  placeSlug: string | null;
  placeCertainty: PublicCertainty;
  billedAs: string | null;
  /** The show's band, when it is public; its group picks the card's colours. */
  band: PublicShow["band"];
  /** "Canceled", "Spurious (probable)"; null for a show that took place. */
  statusWords: string | null;
  setlist: CompactSetlist;
  /** The show's count of songs and fragments, by the counting rules (`countSongs`). */
  count: SongCount;
  /** The first line of the show's first public note, as plain words, cut short (`noteLead`). Null with no public note. */
  noteLead: string | null;
  /** Why a set's setlist is incomplete, once per reason, in set order. */
  incompleteReasons: string[];
  /** The other acts on the bill (`showBillOf`); null when no other public act shares it. */
  bill: ShowBill | null;
}

/** A record that a text filter matched, named and linked on the list. */
export interface ShowListMatch {
  kind: "song" | "place" | "band" | "person";
  name: string;
  /** The record's public page, or null when it has none. */
  href: string | null;
}

/** One band-group chip (P2): one of the six groups. */
export interface BandChip {
  /** The value in the address: the group's key, such as `dinosaurs`. */
  value: string;
  label: string;
  /** The shows the chip lists under every other filter. */
  count: number;
  chosen: boolean;
}

/** The shows index (P2): the years with their counts, and the six group chips. */
export interface PublicShowIndex {
  years: { year: number; count: number }[];
  /** The counted shows under the chosen groups. */
  total: number;
  /** The counted shows with a year: what the bars in `years` add up to. `total` also counts undated shows. */
  datedTotal: number;
  chips: BandChip[];
  /** All counted shows, under every group. */
  allBands: number;
}

export interface PublicShowList {
  /** The shows that pass every filter. */
  total: number;
  page: number;
  pages: number;
  cards: PublicShowCard[];
  /** Every year with its count of shows under the band choice, whatever the date filter: the year strip. */
  years: { year: number; count: number }[];
  chips: BandChip[];
  /** The shows under every filter but the chips: the "All bands" count. */
  allBands: number;
  matches: ShowListMatch[];
  /** The text filters that matched no record, by name of the filter ("song", "place", "who"). */
  unmatched: ("song" | "place" | "who")[];
}
