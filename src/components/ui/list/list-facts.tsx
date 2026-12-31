import type { Crumb } from "@/components/ui/breadcrumbs";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { countLabel, LIST_FACT_LABELS, yearSpanText } from "@/lib/data/wording";
import { groupThemeClass } from "@/lib/band-theme";
import { listFilterHref, NO_LINK_FILTERS, type LinkFilters } from "@/lib/shows/link-filters";
import { listCrumb, listHeadingName, listThemeGroup } from "@/lib/shows/list-title";
import { isSingle, periodSteps, periodText, periodWords, type Period } from "@/lib/shows/period";
import { listFacts, passes, yearsWithShows, type BandListFacts, type BrowserFilter, type ListFacts, type ShowFlags } from "@/lib/shows/show-filters";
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
  return span && text ? [{ label: countLabel(LIST_FACT_LABELS.years, span.last - span.first + 1), value: text }] : [];
}

/** The two counts that a show list and a song page share: Setlists and With a recording. */
export function setlistTiles(facts: Pick<ListFacts, "setlists" | "recordings">): TextTile[] {
  return [counted(LIST_FACT_LABELS.setlists, facts.setlists), counted(LIST_FACT_LABELS.recordings, facts.recordings)];
}

/**
 * The key facts of a show list (HSA-670): Shows, Setlists, With a recording, and the Years when
 * given (the whole list; a period's own page leaves them out).
 */
export function showListTiles(facts: ListFacts, span: Span = null): TextTile[] {
  return [counted(LIST_FACT_LABELS.shows, facts.shows), ...setlistTiles(facts), ...years(span)];
}

/** The key facts of the song list: its songs, the archive's setlists and its years. */
export function songListTiles(songs: number, facts: ListFacts, span: Span): TextTile[] {
  return [counted(LIST_FACT_LABELS.songs, songs), counted(LIST_FACT_LABELS.setlists, facts.setlists), ...years(span)];
}

/** The key facts of the place list: venues, towns and countries with a counted show. */
export function placeListTiles(totals: { venues: number; towns: number; countries: number }): TextTile[] {
  return [counted(LIST_FACT_LABELS.venues, totals.venues), counted(LIST_FACT_LABELS.towns, totals.towns), counted(LIST_FACT_LABELS.countries, totals.countries)];
}

/** The key facts of the band list (HSA-681): solo shows, shows with a band, guest appearances. "With a band" keeps its words under 1. */
export function bandListTiles(facts: BandListFacts): TextTile[] {
  return [counted(LIST_FACT_LABELS.solo, facts.solo), { label: LIST_FACT_LABELS.withBand, value: facts.withBand.toLocaleString("en-US") }, counted(LIST_FACT_LABELS.guest, facts.guest)];
}

/** A step of the header to the period before or after (HSA-672): its words ("1977"), its address, and the period as address text. */
export interface PeriodStep {
  words: string;
  href: string;
  period: string;
}

/** What the tinted header of a list shows, as plain JSON: its title, the breadcrumb's steps before it, the steps to the period either side, and the key facts. */
export interface ListHeading {
  name: string;
  /** The steps before the last one; none: no breadcrumb. */
  steps: Crumb[];
  /** The breadcrumb's last step: the filters by name. Left out: the title. */
  crumb?: string;
  /** The theme class of the header: the band picked, else Hunter's. */
  theme: string;
  /** The ‹ › steps of a single year, month or day: each null at the first or last. Null: no steps. */
  around: { before: PeriodStep | null; after: PeriodStep | null } | null;
  tiles: TextTile[];
}

/**
 * The steps of a single year, month or day (HSA-594, HSA-672): a year steps to the nearest year with
 * shows (`periodSteps`), a month or a day by one. Each step keeps the other filters in its address
 * (`listFilterHref`). Null for any other filter, a day of any year too.
 */
function aroundOf(flags: readonly ShowFlags[], filter: BrowserFilter, links: LinkFilters): ListHeading["around"] {
  const { dates } = filter;
  if (!dates || !isSingle(dates) || filter.on) return null;
  const { before, after } = periodSteps(dates, yearsWithShows(flags));
  const step = (period: Period | null): PeriodStep | null => (period ? { words: periodWords(period), href: listFilterHref({ ...filter, dates: period }, links), period: periodText(period) } : null);
  return { before: step(before), after: step(after) };
}

/** The first and last year of these shows; null when none has a year. */
function yearsOf(flags: readonly ShowFlags[]): Span {
  const found = yearsWithShows(flags);
  return found.length > 0 ? { first: found[0], last: found[found.length - 1] } : null;
}

/**
 * The show list's header for its filters (HSA-670, HSA-674), the one rule of the server and of the
 * browser: the title names the filters (`listHeadingName`); under any filter, the breadcrumb is
 * "Shows" and each filter's name (`listCrumb`), and for a single year, month or day the steps either
 * side (`aroundOf`); the key facts count the shows the list shows, with their years when no date is
 * set; and the colour is the picked band's (`listThemeGroup`). The server draws it from the address;
 * the pill row sends it to the header after each change (`ListHero`). `links` is the filters the
 * server applied: `flags` are the shows they leave.
 */
export function showListHeading(flags: readonly ShowFlags[], filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS): ListHeading {
  const dated = filter.dates !== null || filter.on !== null;
  const crumb = listCrumb(filter, links);
  return {
    name: listHeadingName(filter, links),
    steps: crumb === null ? [] : [{ name: "Shows", path: SHOWS_LIST.path }],
    ...(crumb !== null && { crumb }),
    theme: groupThemeClass(listThemeGroup(filter, links)),
    around: aroundOf(flags, filter, links),
    tiles: showListTiles(listFacts(flags, filter), dated ? null : yearsOf(flags.filter((show) => passes(show, filter)))),
  };
}
