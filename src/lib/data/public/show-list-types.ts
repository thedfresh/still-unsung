import type { CompactSetlist } from "@/lib/data/setlist/compact";
import type { PublicCertainty, PublicDateParts } from "./show-types";

/** One show in a list: the show card (A2.1, A2.7), with its compact setlist. */
export interface PublicShowCard {
  id: number;
  slug: string | null;
  date: PublicDateParts;
  /** The time as the page prints it (`timeText`): "8 PM" when confirmed, else the label ("Early"). */
  timeText: string | null;
  placeName: string | null;
  /** The place page, when the place is public and has a slug. */
  placeSlug: string | null;
  placeCertainty: PublicCertainty;
  billedAs: string | null;
  band: { name: string; slug: string | null } | null;
  /** "Canceled", "Spurious (probable)"; null for a show that took place. */
  statusWords: string | null;
  setlist: CompactSetlist;
}

/** A record that a text filter matched, named and linked on the list. */
export interface ShowListMatch {
  kind: "song" | "place" | "band" | "person";
  name: string;
  /** The record's public page, or null when it has none. */
  href: string | null;
}

/** One band chip (A2.2): a band of Hunter's own, or every band he sat in with. */
export interface BandChip {
  /** The value in the address: the band's slug, or `sat-in`. */
  value: string;
  label: string;
  /** The shows the chip lists under every other filter. */
  count: number;
  chosen: boolean;
}

export interface PublicShowList {
  /** The shows that pass every filter. */
  total: number;
  page: number;
  pages: number;
  cards: PublicShowCard[];
  chips: BandChip[];
  /** The shows under every filter but the chips: the "All bands" count. */
  allBands: number;
  matches: ShowListMatch[];
  /** The text filters that matched no record, by name of the filter ("song", "place", "who"). */
  unmatched: ("song" | "place" | "who")[];
}
