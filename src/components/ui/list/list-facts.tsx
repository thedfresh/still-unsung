import type { Crumb } from "@/components/ui/breadcrumbs";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { countLabel, LIST_FACT_LABELS, yearSpanText } from "@/lib/data/wording";
import { isSingle, periodSteps, periodText, periodWords, type Period } from "@/lib/shows/period";
import { listFacts, listFilterHref, listHeadingName, NO_BROWSER_FILTER, yearsWithShows, type BrowserFilter, type ListFacts, type ShowFlags } from "@/lib/shows/show-filters";
import { SHOWS_LIST } from "@/lib/shows/show-list";

type Span = { first: number; last: number } | null;

/** A key fact as plain text, so the browser can get it as JSON (`ListHeading`). */
export type TextTile = FactTile & { value: string };

/** A counted key fact: the bare number, and its label in the singular under 1. */
function counted(label: string, count: number): TextTile {
  return { label: countLabel(label, count), value: count.toLocaleString("en-US") };
}

/** The years of the list as a key fact, or none when no show has a year. */
function years(span: Span): TextTile[] {
  const text = span ? yearSpanText(span.first, span.last) : null;
  return text ? [{ label: LIST_FACT_LABELS.years, value: text }] : [];
}

/**
 * The key facts of a show list (HSA-670): Shows, Setlists, With a recording, and the Years when
 * given (the whole list; a period's own page leaves them out).
 */
export function showListTiles(facts: ListFacts, span: Span = null): TextTile[] {
  return [counted(LIST_FACT_LABELS.shows, facts.shows), counted(LIST_FACT_LABELS.setlists, facts.setlists), counted(LIST_FACT_LABELS.recordings, facts.recordings), ...years(span)];
}

/** The key facts of the song list: its songs, the archive's setlists and its years. */
export function songListTiles(songs: number, facts: ListFacts, span: Span): TextTile[] {
  return [counted(LIST_FACT_LABELS.songs, songs), counted(LIST_FACT_LABELS.setlists, facts.setlists), ...years(span)];
}

/** The key facts of the place list: venues, towns and countries with a counted show. */
export function placeListTiles(totals: { venues: number; towns: number; countries: number }): TextTile[] {
  return [counted(LIST_FACT_LABELS.venues, totals.venues), counted(LIST_FACT_LABELS.towns, totals.towns), counted(LIST_FACT_LABELS.countries, totals.countries)];
}

/** The address of a list under a filter. */
export type FilterHref = (filter: BrowserFilter) => string;

/** A step of the header to the period before or after (HSA-672): its words ("1977"), its address, and the period as address text. */
export interface PeriodStep {
  words: string;
  href: string;
  period: string;
}

/** What the tinted header of a list shows, as plain JSON: its title, the breadcrumb's steps before it, the steps to the period either side, and the key facts. */
export interface ListHeading {
  name: string;
  /** The steps before the title; none: no breadcrumb. */
  steps: Crumb[];
  /** The ‹ › steps of a single year, month or day: each null at the first or last. Null: no steps. */
  around: { before: PeriodStep | null; after: PeriodStep | null } | null;
  tiles: TextTile[];
}

/**
 * The steps of a single year, month or day (HSA-594, HSA-672): a year steps to the nearest year with
 * shows (`periodSteps`), a month or a day by one. Each step keeps the other filters in its address
 * (`hrefOf`). Null for any other filter, a day of any year too.
 */
function aroundOf(flags: readonly ShowFlags[], filter: BrowserFilter, hrefOf: FilterHref): ListHeading["around"] {
  const { dates } = filter;
  if (!dates || !isSingle(dates) || filter.on) return null;
  const { before, after } = periodSteps(dates, yearsWithShows(flags));
  const step = (period: Period | null): PeriodStep | null => (period ? { words: periodWords(period), href: hrefOf({ ...filter, dates: period }), period: periodText(period) } : null);
  return { before: step(before), after: step(after) };
}

/**
 * The show list's header for a filter (HSA-670), the one rule of the server and of the browser:
 * the title (`listHeadingName`); under a date, the breadcrumb "Shows", and for a single year, month
 * or day the steps either side (`aroundOf`); and the key facts of the shows in the filter's dates,
 * with the years only when no date is set. The server draws it from the address; the pill row sends
 * it to the header after each change (`ListHero`). `hrefOf` is the page's own address rule: a page
 * whose address also has a filter from a link (a song, a player, a place) gives one that keeps it.
 */
export function showListHeading(flags: readonly ShowFlags[], span: Span, filter: BrowserFilter, hrefOf: FilterHref = listFilterHref): ListHeading {
  const { dates, on } = filter;
  const dated = dates !== null || on !== null;
  return {
    name: listHeadingName(filter),
    steps: dated ? [{ name: "Shows", path: SHOWS_LIST.path }] : [],
    around: aroundOf(flags, filter, hrefOf),
    tiles: showListTiles(listFacts(flags, { ...NO_BROWSER_FILTER, dates, on }), dated ? null : span),
  };
}
