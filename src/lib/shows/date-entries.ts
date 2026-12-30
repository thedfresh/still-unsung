import type { PublicTimelineCard } from "@/lib/data/public/card-types";

/**
 * The list of dates on a band, place or song page (plan log, 2026-12-30, "One design: the list of
 * dates on band and place pages"). The shows go by year, in order. An entry is the dates, one under
 * another, with the venue beside them: shows in a row at one venue share an entry. Years in a row
 * with fewer than five shows each share a heading ("1962–1975").
 */

/** What the rule reads of a show. */
export type DateEntryShow = Pick<PublicTimelineCard, "id" | "date" | "placeLine" | "placeCertainty" | "band" | "kind" | "statusWords">;

/** A year with fewer shows than this shares its heading with the years next to it that have fewer too. */
export const FEW_IN_A_YEAR = 5;

/** A heading of the list: one year, or a run of years with few shows; `first` is null for the shows with no known year. */
export interface DateYears<T> {
  key: string;
  first: number | null;
  last: number | null;
  shows: T[];
}

/**
 * The key of what an entry shows once for all its dates: the venue as the entry reads it (every
 * name, the venue's "?"), the band, the kind of show and the status. Null for a show with no known
 * place: it never shares an entry.
 */
function entryKey(show: DateEntryShow): string | null {
  if (show.placeLine.length === 0) return null;
  return JSON.stringify([show.placeLine.map((part) => [part.name, part.slug]), show.placeCertainty, show.band?.slug ?? show.band?.name ?? null, show.kind, show.statusWords]);
}

/** The entries of a list of shows, in its order: each entry is one show, or a run of shows at one venue. */
export function dateEntries<T extends DateEntryShow>(shows: readonly T[]): T[][] {
  const entries: T[][] = [];
  let lastKey: string | null = null;
  for (const show of shows) {
    const key = entryKey(show);
    const entry = entries.at(-1);
    if (entry && key !== null && key === lastKey) entry.push(show);
    else entries.push([show]);
    lastKey = key;
  }
  return entries;
}

/** The shows by year, in the list's order: a run of shows with one year, or with no known year. */
function byYear<T extends DateEntryShow>(shows: readonly T[]): DateYears<T>[] {
  const groups: DateYears<T>[] = [];
  for (const show of shows) {
    const year = show.date.dateYear;
    const group = groups.at(-1);
    if (group && group.first === year) group.shows.push(show);
    else groups.push({ key: year === null ? "unknown" : String(year), first: year, last: year, shows: [show] });
  }
  return groups;
}

/** True when a year group has few shows and a known year, so it may share its heading. */
const isFew = (group: DateYears<unknown>): boolean => group.first !== null && group.shows.length < FEW_IN_A_YEAR;

/**
 * The headings of the list: each year with its shows, in order. Years next to each other in the
 * list that each have fewer than `FEW_IN_A_YEAR` shows share one heading, from the first year to
 * the last.
 */
export function dateYears<T extends DateEntryShow>(shows: readonly T[]): DateYears<T>[] {
  const headings: DateYears<T>[] = [];
  let joinable = false;
  for (const group of byYear(shows)) {
    const last = headings.at(-1);
    if (last && joinable && isFew(group)) {
      last.shows.push(...group.shows);
      last.last = group.last;
      last.key = `${last.first}-${group.last}`;
      continue;
    }
    headings.push(group);
    joinable = isFew(group);
  }
  return headings;
}
