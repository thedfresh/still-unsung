import type { PlaceLinePart } from "@/lib/data/labels/place-line";
import type { ShowBill } from "@/lib/bills/lines";
import type { CompactSetlist } from "@/lib/data/setlist/compact";
import type { SongCount } from "@/lib/data/setlist/numbers";
import type { ShowSetlist } from "@/lib/shows/setlist";
import type { ShowFlags } from "@/lib/shows/show-filters";
import type { PublicCertainty, PublicDateParts, PublicShow } from "./show-types";

/**
 * One show in a list: the show card (A2.1, A2.7), with its compact setlist. The year list, the
 * homepage, the shows that weren't, and the place and band pages all read it (`getShowCards`).
 */
export interface PublicShowCard {
  id: number;
  slug: string | null;
  date: PublicDateParts;
  /** The label beside the date (`timeText`): "Early"; null when the show has none. Never a clock time. */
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
  /** "Canceled", "Spurious"; null for a show that took place, in doubt or not. */
  statusWords: string | null;
  /** False for a show that did not take place (canceled, spurious), however sure that is. A doubtful show that took place stays true. */
  tookPlace: boolean;
  /** The doubt of the status in words, for a "?" mark (`statusDoubtWords`): after the date for a show that took place, else after `statusWords`. Null when sure. */
  statusDoubt: string | null;
  /** The show type when it is not a public performance (`showTypeNote`): "Studio Session", "Interview". */
  kind: string | null;
  /** False at a show whose type does not count (item 189): its setlist line is marked as not counted, and `count` is empty. */
  counted: boolean;
  setlist: CompactSetlist;
  /** The show page's Complete view setlist with its numbered notes (`buildShowSetlist`, HSA-585): the card draws the show page's own lines. */
  lines: ShowSetlist;
  /** The show has a setlist (`hasSetlist`): else the card says "No setlist is known for this show." */
  listed: boolean;
  /** The show has a public recording: the card's headphones mark (HSA-585). */
  hasRecording: boolean;
  /** The show's count of songs and fragments, by the counting rules (`countSongs`). */
  count: SongCount;
  /** The first line of the show's first public note, as plain words, cut short (`noteLead`). Null with no public note. */
  noteLead: string | null;
  /** Why a set's setlist is incomplete, once per reason, in set order. */
  incompleteReasons: string[];
  /** The other acts on the bill (`showBillOf`); null when no other public act shares it. */
  bill: ShowBill | null;
}

/**
 * One show as a timeline card (`TimelineCard`, HSA-601): only what the card draws. The year,
 * month and day pages, the home page and a band's page read it (`getTimelineCards`). The place
 * name feeds the home page's example searches.
 */
export type PublicTimelineCard = Pick<
  PublicShowCard,
  "id" | "slug" | "date" | "timeText" | "placeName" | "placeLine" | "placeCertainty" | "band" | "kind" | "statusWords" | "tookPlace" | "statusDoubt" | "hasRecording" | "listed" | "lines"
>;

/** One show in a list of dates (`DateList`): a timeline card with no setlist lines, so a song's list of dates reads no setlist (`readShowDates`). */
export type PublicShowDate = Omit<PublicTimelineCard, "lines">;

/** A record page's listed shows, in the show order, with the facts its filter row and key facts read (`ShowFlags`) and the ends of their years. */
export interface ListedShows<Show extends PublicShowDate = PublicTimelineCard> {
  rows: Show[];
  flags: ShowFlags[];
  span: { first: number; last: number } | null;
}

/** What a page lists, with only what that list draws: the list of dates, or the shows with their setlists. `More` is what the page adds to each show. */
export type ShowsOrDates<More = unknown> = { kind: "dates"; shows: ListedShows<PublicShowDate & More> } | { kind: "setlists"; shows: ListedShows<PublicTimelineCard & More> };

/**
 * One show as a line of a record's table (HSA-557), such as a place's shows: the card's date, place,
 * band and type, with no setlist, so a table of every show stays quick (`getShowLines`).
 */
export type PublicShowLine = Pick<PublicShowCard, "id" | "slug" | "date" | "timeText" | "placeName" | "placeLine" | "placeSlug" | "placeCertainty" | "band" | "kind" | "statusWords" | "tookPlace" | "statusDoubt"> & {
  /** The show has a public recording, for the headphones mark. Only a read that draws the mark sets it (a place's table). */
  hasRecording?: boolean;
};
