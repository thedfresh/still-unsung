import type { Crumb } from "@/components/ui/breadcrumbs";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { countLabel, LIST_FACT_LABELS, yearSpanText } from "@/lib/data/wording";
import { listFacts, listHeadingName, NO_BROWSER_FILTER, type BrowserFilter, type ListFacts, type ShowFlags } from "@/lib/shows/show-filters";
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

/** What the tinted header of a list shows, as plain JSON: its title, the breadcrumb's steps before it, and the key facts. */
export interface ListHeading {
  name: string;
  /** The steps before the title; none: no breadcrumb. */
  steps: Crumb[];
  tiles: TextTile[];
}

/**
 * The show list's header for a filter (HSA-670), the one rule of the server and of the browser:
 * the title (`listHeadingName`); under a date, the breadcrumb "Shows"; and the key facts of the
 * shows in the filter's dates, with the years only when no date is set. The server draws it from
 * the address; the pill row sends it to the header after each change (`ListHero`).
 */
export function showListHeading(flags: readonly ShowFlags[], span: Span, filter: BrowserFilter): ListHeading {
  const { dates } = filter;
  return {
    name: listHeadingName(filter),
    steps: dates ? [{ name: "Shows", path: SHOWS_LIST.path }] : [],
    tiles: showListTiles(listFacts(flags, { ...NO_BROWSER_FILTER, dates }), dates ? null : span),
  };
}
