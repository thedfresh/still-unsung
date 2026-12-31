/**
 * The show list's filters that the server applies (HSA-674): a band or player (`who`), a place
 * (`place`), a song (`song`), the shows that weren't (`all`), and a date or a day the list cannot
 * read. They choose which shows the page loads; the pill row then filters those shows in the
 * browser (`show-filters.ts`). A song's or a player's shows are a new page from the server, so no
 * page carries the songs and players of every show (the measurement is on the ticket).
 *
 * A picked name in the address is the record's own slug: `song=box-of-rain`, `place=portland`,
 * `who=band:comfort`, `who=person:invented-player`. Any other text is an older address: every
 * record whose name holds it. Pure: no database, no React.
 */
import type { BandGroup } from "@/lib/band-group";
import { BAND_VIEW_KEY, bandViewHref, type BandView } from "@/lib/bands/band-views";
import { isPlainList, listHref } from "@/lib/lists/address";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { periodPath } from "./period";
import { serverQueryOf, withBrowserFilter, type BrowserFilter } from "./show-filters";
import { PLAIN_SHOW_LIST, SHOW_PICK_WORDS, SHOWS_LIST } from "./show-list";

/** The filters that name records, in the filter row's order. */
export const PICK_KEYS = ["who", "place", "song"] as const;
export type PickKey = (typeof PICK_KEYS)[number];

/** One control of a filter row. */
export type FilterKey = "dates" | PickKey | "kinds" | "setlist" | "rec";

/** The record whose page a filter row is on (HSA-676): its shows are the ones the row filters. */
export interface FixedRecord {
  kind: "Band" | "Place" | "Work" | "Person";
  slug: string;
}

/**
 * A filter row (HSA-676): where it is and what it has. The show list has one (`SHOWS_BAR`); a
 * record page has one for each of its tabs with a row (`record-bars.ts`). The address keys are the
 * same everywhere. Plain JSON: the browser gets it.
 */
export interface FilterBar {
  /** The path of its page. */
  path: string;
  /** The tab it is on: every address of the row keeps it. Null for the show list, which has no tabs. */
  view: BandView | null;
  /** The record of the page; null for the show list. */
  record: FixedRecord | null;
  /** Its controls, in the row's order: the dates and the pickers, then the rest. */
  filters: readonly FilterKey[];
  /** True when its places are the venues inside the record: the button reads "Venue". */
  venues?: boolean;
  /** Query keys that every address of the row keeps: the search page's text (`q`, HSA-678). */
  keep?: [string, string][];
}

/** The show list's own row. */
export const SHOWS_BAR: FilterBar = { path: SHOWS_LIST.path, view: null, record: null, filters: ["dates", "who", "place", "song", "kinds", "setlist", "rec"] };

/** The address of a row with no filter: its page, at its tab. */
export function barHref(bar: FilterBar): string {
  return withParams(bar.view ? bandViewHref(bar.path, bar.view) : bar.path, [...(bar.keep ?? [])]);
}

/** One filter that names a record, as the page shows it. Plain JSON: the browser gets it. */
export interface ListPick {
  key: PickKey;
  /** Its value in the address: the record's slug when it names one record, else the text as given. */
  value: string;
  /** Its name in the filter row and the title: "Box Of Rain", "Portland, OR"; the text in quotes when it names several records or none. */
  label: string;
  /** How many records it names. None: no show passes. */
  found: number;
  /** The band's group, for the header's colour: a pick of one band. */
  group?: BandGroup;
  /** True for a venue: a show is at it. A town, a region or a country has shows in it. */
  venue?: boolean;
  /** The pages of the songs it names: the setlists mark the links to them (`songMarkStyle`). */
  songs?: string[];
}

/** Every filter of an address that the server applies. */
export interface LinkFilters {
  picks: ListPick[];
  /** The shows that weren't are in the list too. */
  all: boolean;
  /** A date the list cannot read, as given; empty for none. */
  date: string;
  /** A day of the year the list cannot read, as given; empty for none. */
  on: string;
  /** The band and kind values the list does not know, as in the address: "band=nonsense". */
  unread: string[];
}

export const NO_LINK_FILTERS: LinkFilters = { picks: [], all: false, date: "", on: "", unread: [] };

/** True when the server must choose the shows of this address. */
export function hasLinkFilters(query: ShowListQuery): boolean {
  return !isPlainList(SHOWS_LIST, serverQueryOf(query));
}

/** The server's filters of an address, with the names its records have (`picks`). */
export function linkFiltersOf(query: ShowListQuery, picks: ListPick[]): LinkFilters {
  const { all, date, on, unread } = serverQueryOf(query);
  return { picks, all, date, on, unread };
}

/** "band=nonsense" as its key and its value. */
function unreadParts(text: string): [string, string] {
  const at = text.indexOf("=");
  return [text.slice(0, at), text.slice(at + 1)];
}

/** An address with more parameters at its end. */
function withParams(href: string, params: [string, string][]): string {
  return params.length > 0 ? `${href}${href.includes("?") ? "&" : "?"}${new URLSearchParams(params)}` : href;
}

/**
 * The one address of a list under its filters. The show list (HSA-631, HSA-674) has the date span
 * as the path (one year, month or day: `/shows/1979`; whole years: `/shows/1977-1979`; any other
 * range: `/shows/1978-05--1978-08`; no date: `/shows`), every other filter in the query. A record
 * page (`bar`, HSA-676) keeps its own path and its tab, with the dates in the query too.
 */
export function listFilterHref(filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS, bar: FilterBar = SHOWS_BAR): string {
  const inPath = bar.record === null && filter.dates !== null;
  const path = inPath && filter.dates ? periodPath(filter.dates) : bar.path;
  const picked = Object.fromEntries(links.picks.map((pick) => [pick.key, pick.value]));
  // A date the list can read takes the place of one it cannot.
  const own = { ...PLAIN_SHOW_LIST, ...picked, all: links.all, date: filter.dates ? "" : links.date, on: links.on };
  const href = listHref({ ...SHOWS_LIST, path }, withBrowserFilter(own, inPath ? { ...filter, dates: null } : filter));
  const view: [string, string][] = bar.view && bar.view !== "dates" ? [[BAND_VIEW_KEY, bar.view]] : [];
  return withParams(href, [...(bar.keep ?? []), ...links.unread.map(unreadParts), ...view]);
}

/**
 * The list's address with one picker's name picked (HSA-679): the new pick takes the place of the
 * old one of its key, and every other filter stays. A pick is a link: the server loads its shows.
 */
export function pickHref(key: PickKey, value: string, filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS, bar: FilterBar = SHOWS_BAR): string {
  const others = links.picks.filter((pick) => pick.key !== key);
  return listFilterHref(filter, { ...links, picks: [...others, { key, value, label: value, found: 1 }] }, bar);
}

/** The key of a picker's names that holds the record of the page (`fixedRecordText`). */
export const PICK_RECORD_KEY = "record";

/** Each record kind's word in the pickers' address: a song page says "song", as its own address does. */
const RECORD_WORDS: Record<FixedRecord["kind"], string> = { Band: "band", Place: "place", Work: "song", Person: "person" };

/** A page's record as the pickers' address holds it: "place:testville", "song:ripple". */
const fixedRecordText = (record: FixedRecord): string => `${RECORD_WORDS[record.kind]}:${record.slug}`;

/** The record a pickers' address holds, or null for text that names none. */
export function parseFixedRecord(text: string): FixedRecord | null {
  const [, word, slug] = /^(band|place|song|person):([a-z0-9-]+)$/.exec(text) ?? [];
  if (!word || !slug) return null;
  switch (word) {
    case "band":
      return { kind: "Band", slug };
    case "place":
      return { kind: "Place", slug };
    case "person":
      return { kind: "Person", slug };
    default:
      return { kind: "Work", slug };
  }
}

/** The path of the pickers' names (`src/app/api/show-picks/route.ts`). */
export const SHOW_PICKS_PATH = "/api/show-picks";

/**
 * The address of one picker's names (HSA-679): the list's whole filter, the browser's too, so each
 * count is what the list shows after the pick. The picker's own pick stays, so it is always offered.
 * On a record page the address names the record too: only its shows count.
 */
export function pickOptionsHref(key: PickKey, filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS, bar: FilterBar = SHOWS_BAR): string {
  const picked = Object.fromEntries(links.picks.map((pick) => [pick.key, pick.value]));
  const own = withBrowserFilter({ ...PLAIN_SHOW_LIST, ...picked, all: links.all, date: links.date, on: links.on }, filter);
  const href = listHref({ ...SHOWS_LIST, path: SHOW_PICKS_PATH }, own);
  const record: [string, string][] = bar.record ? [[PICK_RECORD_KEY, fixedRecordText(bar.record)]] : [];
  return withParams(href, [...links.unread.map(unreadParts), ["pick", key], ...record]);
}

/** The name of a picker's button: "Venue" for the places inside a town, region or country. */
export function pickLabel(key: PickKey, bar: FilterBar = SHOWS_BAR): string {
  return key === "place" && bar.venues ? SHOW_PICK_WORDS.venue : SHOW_PICK_WORDS.label[key];
}

/** The words in a picker's search box; for the venues of a place, their number (`count`). */
export function pickFind(key: PickKey, count: number, bar: FilterBar = SHOWS_BAR): string {
  return key === "place" && bar.venues ? SHOW_PICK_WORDS.findVenue(count) : SHOW_PICK_WORDS.find[key];
}

/** One of the server's filters as a pill that is on: its name, and the list without it. */
export interface LinkPill {
  /** One of its own per pill of the row. */
  key: string;
  label: string;
  /** What the filter is, for a screen reader: "Song: Box Of Rain". */
  spoken: string;
  href: string;
}

/** The pills of the server's filters (HSA-674). Each pill's address drops its own filter and keeps every other one. */
export function linkPills(links: LinkFilters, filter: BrowserFilter, bar: FilterBar = SHOWS_BAR): LinkPill[] {
  const without = (change: Partial<LinkFilters>) => listFilterHref(filter, { ...links, ...change }, bar);
  const pill = (key: LinkPill["key"], kind: string | null, label: string, change: Partial<LinkFilters>): LinkPill => ({ key, label, spoken: kind ? `${kind}: ${label}` : label, href: without(change) });
  return [
    ...(links.date ? [pill("date", "Date", `“${links.date}”`, { date: "" })] : []),
    ...(links.on ? [pill("on", "Day", `“${links.on}”`, { on: "" })] : []),
    ...links.picks.map((pick) => pill(pick.key, pickLabel(pick.key, bar), pick.label, { picks: links.picks.filter((one) => one !== pick) })),
    ...(links.all ? [pill("all", null, "With the shows that weren't", { all: false })] : []),
    ...links.unread.map((text) => {
      const [key, value] = unreadParts(text);
      return pill(text, key === "band" ? "Band" : "Kind of show", `“${value}”`, { unread: links.unread.filter((one) => one !== text) });
    }),
  ];
}

const UNKNOWN_WORDS: Record<PickKey, string> = {
  who: "No band or person in the archive has the name",
  place: "No place in the archive has the name",
  song: "No song in the archive has the title",
};

/** One line for each filter that can match no show at all: a name the archive does not have, a date the list cannot read. */
export function unknownLines(links: LinkFilters): string[] {
  return [
    ...(links.date ? [`The list cannot read the date “${links.date}”.`] : []),
    ...(links.on ? [`The list cannot read the day “${links.on}”.`] : []),
    ...links.unread.map((text) => {
      const [key, value] = unreadParts(text);
      return key === "band" ? `The list has no band group “${value}”.` : `The list has no kind of show “${value}”.`;
    }),
    ...links.picks.filter((pick) => pick.found === 0).map((pick) => `${UNKNOWN_WORDS[pick.key]} ${pick.label}.`),
  ];
}

/**
 * The style that marks the picked song in each setlist (HSA-674): every link to its page in a set's
 * line. The rows carry nothing for it, so the stored list stays as it is. Null with no song picked.
 */
export function songMarkStyle(links: LinkFilters): string | null {
  return markStyle(links.picks.flatMap((pick) => pick.songs ?? []), [".card-set"]);
}

/**
 * The style that marks a song page's own song in each setlist (HSA-677): in a set's line, and in the
 * notes under it, where a fragment or a quote is named. Null for a song with no page.
 */
export function songPageMarkStyle(songPage: string): string | null {
  return markStyle([songPage], [".card-set", ".card-notes"]);
}

/** The style that marks the links to these song pages inside `parts` of a card. */
function markStyle(songPages: readonly string[], parts: readonly string[]): string | null {
  const pages = songPages.filter((page) => /^\/songs\/[a-z0-9-]+$/.test(page));
  if (pages.length === 0) return null;
  return `${pages.flatMap((page) => parts.map((part) => `${part} a[href="${page}"]`)).join(",")}{background:var(--color-hit);font-weight:600;padding:1px 4px;margin:0 -2px;border-radius:3px}`;
}
