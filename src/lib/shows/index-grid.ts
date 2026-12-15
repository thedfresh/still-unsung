import type { BandGroup } from "@/lib/band-group";
import type { WordsProgress } from "@/lib/data/progress/rules";
import type { GridSpec } from "@/lib/lists/grid";
import { parseShowSearch } from "./search";

/**
 * The Shows index as one grid (HSA-548): what each row carries for the chips and the sort, and the
 * spec that filters and sorts the rows. The browser and the record's previous and next links
 * (`indexSteps`) read this one spec. Each flag is worked out on the server by its rule's module
 * (`listShows`); here the browser only reads it.
 */
export interface ShowGridFacts {
  /** The show's place in the one show order; null for a show with no year, which sorts last. */
  order: number | null;
  /** The scheduled time in minutes from midnight, whatever its certainty; null for none. */
  minutes: number | null;
  /** The last change, in milliseconds: the "Recently changed" order. */
  changed: number;
  /** The date parts the search box matches ("1980-11"): the stored parts, null when unknown. */
  when: { year: number | null; month: number | null; day: number | null };
  /** Each year the show runs in (`orderedShowYears`): the year chip. */
  years: number[];
  group: BandGroup;
  status: string;
  /** The public may not see the show (`hiddenWhere`). */
  hidden: boolean;
  /** The "Words not done" chip (`showWordsNotDoneWhere`). */
  wordsNotDone: boolean;
  /** The "No source" chip (`showNoSourceWhere`). */
  noSource: boolean;
  /** The place names the search box matches: the name on the show and every name of its place. */
  names: string[];
}

/** The fields of a Shows row that the spec reads. */
export interface ShowGridRow {
  id: number;
  band: string | null;
  placeName: string | null;
  segmentCount: number;
  words: WordsProgress;
  citations: number;
  grid: ShowGridFacts;
}

/** The chips of the Shows grid: the address params that the browser filters by. */
export const SHOW_GRID_CHIPS = ["year", "group", "wordsNotDone", "noSource", "notPublic", "status"] as const;

/** The share of the words documented, for the sort: none to document sorts last. */
export const wordsShare = (words: WordsProgress): number | null => (words.of === 0 ? null : words.done / words.of);

/** True when the show's date holds a date typed in the search box; null for a place name. */
function dateMatch(row: ShowGridRow, q: string): boolean | null {
  const search = parseShowSearch(q);
  if (search.kind !== "date") return search.kind === "all" ? true : null;
  const { when } = row.grid;
  return when.year === search.year && (search.month === null || when.month === search.month) && (search.day === null || when.day === search.day);
}

/** The Shows grid: every column sorts; the date by the one show order (oldest first), the last change newest first. */
export const SHOW_GRID: GridSpec<ShowGridRow> = {
  sorts: [
    { key: "date", firstDir: "asc", value: (row) => row.grid.order },
    { key: "time", firstDir: "asc", value: (row) => row.grid.minutes },
    { key: "band", firstDir: "asc", value: (row) => row.band ?? "" },
    { key: "place", firstDir: "asc", value: (row) => row.placeName ?? "" },
    { key: "segments", firstDir: "desc", value: (row) => row.segmentCount },
    { key: "words", firstDir: "asc", value: (row) => wordsShare(row.words) },
    { key: "sources", firstDir: "desc", value: (row) => row.citations },
    { key: "changed", firstDir: "desc", value: (row) => row.grid.changed },
  ],
  defaultSort: "date",
  // A tie keeps the show order; an undated show goes after the dated ones, by ID.
  tie: (a, b) => (a.grid.order ?? Number.MAX_SAFE_INTEGER) - (b.grid.order ?? Number.MAX_SAFE_INTEGER) || a.id - b.id,
  chips: SHOW_GRID_CHIPS,
  keep: (row, chips) =>
    (chips.year === undefined || row.grid.years.includes(Number(chips.year))) &&
    (chips.group === undefined || row.grid.group === chips.group) &&
    (chips.wordsNotDone !== "1" || row.grid.wordsNotDone) &&
    (chips.noSource !== "1" || row.grid.noSource) &&
    (chips.notPublic !== "1" || row.grid.hidden) &&
    (chips.status === undefined || row.grid.status === chips.status),
  names: (row) => row.grid.names,
  match: dateMatch,
  legacySorts: { oldest: { sort: "date", dir: "asc" }, newest: { sort: "date", dir: "desc" }, recent: { sort: "changed", dir: "desc" } },
};
