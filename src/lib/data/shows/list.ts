import { cutPage } from "@/lib/lists/pages";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { bandGroup, type BandGroup } from "@/lib/band-group";
import { bandThemeClass } from "@/lib/band-theme";
import { orderedShowIds, orderedShowYears, showsInYearWhere } from "@/lib/data/order";
import { insideOf, showsOfNameWhere, tree } from "@/lib/data/places";
import { showWordsNotDoneWhere, showWordsProgress, type WordsProgress } from "@/lib/data/progress";
import { hiddenWhere, publicMarkOf } from "@/lib/data/visibility";
import { publicHref, type ShowsFilter } from "@/lib/record-links";
import { shortDate, showIndexTags, timeText, type IndexTag } from "@/lib/data/wording";
import { parseShowSearch } from "@/lib/shows/search";
import { DEFAULT_SHOW_SORT, type ShowSort } from "@/lib/validation/shows";
import { chosenPlaceName } from "@/lib/data/labels";
import { showCitationCounts, showNoSourceWhere } from "./cited";
import { JOIN, LATEST_PLACE_NAME } from "./review-queries";

export const SHOWS_PER_PAGE = 50;

export interface ShowListRow {
  id: number;
  date: string;
  /** The time label or the confirmed time ("Early", "8 PM"), or null (`timeText`). */
  time: string | null;
  placeName: string | null;
  band: string | null;
  showType: string;
  setCount: number;
  segmentCount: number;
  placeId: number | null;
  bandId: number | null;
  /** The band theme class (`bandThemeClass`): the colour of the band dot and of the row last opened. */
  theme: string;
  /** Words sung, documented: "N of M" segments, by the progress module (`showWordsProgress`). */
  words: WordsProgress;
  /** The citations on the show and on its parts (`showCitationCounts`). */
  citations: number;
  /** What differs from a usual show, in words (`showIndexTags`); empty for a usual show. */
  tags: IndexTag[];
  /** The public page of the show, or null when it has none (no slug, or the show is private). */
  publicHref: string | null;
}

/** The records that a filter names, so the page can say what it filters by and link to them. */
export interface ShowListFilterNames {
  place: { id: number; name: string } | null;
  band: { id: number; name: string } | null;
  work: { id: number; name: string } | null;
}

export interface ShowList {
  filters: ShowListFilterNames;
  rows: ShowListRow[];
  total: number;
  page: number;
  pageCount: number;
  /** The years of the shows the other filters keep, in the show order: the year links. */
  years: number[];
}

/** The `where` for a search text: a date prefix (`1980`, `1980-11`, `1980-11-14`) or a place name. */
function searchWhere(query: string): Prisma.ShowWhereInput {
  const search = parseShowSearch(query);
  if (search.kind === "all") return {};
  if (search.kind === "date") {
    return {
      dateYear: search.year,
      ...(search.month !== null ? { dateMonth: search.month } : {}),
      ...(search.day !== null ? { dateDay: search.day } : {}),
    };
  }
  const match = { contains: search.text, mode: "insensitive" } as const;
  return { OR: [{ placeName: { name: match } }, { place: { names: { some: { name: match } } } }] };
}

/**
 * The shows that have a segment of a work. A show counts once, however many segments of the work
 * it has (a reprise, a medley that comes back to it): "every time played" counts shows (user,
 * 2026-11-27). The work page's count and the shows list both use this, so the numbers agree.
 */
export function showsWithWork(workId: number): Prisma.ShowWhereInput {
  return { sets: { some: { segments: { some: { workId } } } } };
}

/**
 * The `where` for the filters. A place filter includes the places inside it (HSA-185) unless
 * `direct` is set. A work filter finds the shows with a segment of that work.
 */
async function filterWhere(filter: ShowsFilter, db: PrismaClient): Promise<Prisma.ShowWhereInput> {
  const and: Prisma.ShowWhereInput[] = [];
  if (filter.place !== undefined) {
    and.push({ placeId: filter.direct ? filter.place : { in: insideOf((await tree(db)).children, filter.place) } });
  }
  if (filter.placeName !== undefined) and.push(await showsOfNameWhere(db, filter.placeName));
  if (filter.band !== undefined) and.push({ bandId: filter.band });
  if (filter.work !== undefined) and.push(showsWithWork(filter.work));
  if (filter.notPublic) and.push(hiddenWhere("show"));
  if (filter.status !== undefined) and.push({ status: filter.status });
  if (filter.group !== undefined) and.push(await groupWhere(filter.group, db));
  if (filter.wordsNotDone) and.push(showWordsNotDoneWhere());
  if (filter.noSource) and.push(showNoSourceWhere());
  return and.length > 0 ? { AND: and } : {};
}

/**
 * The shows of one band group (HSA-502), by the band-group module: the show's own band, public or
 * not. A show with no band is Ad Hoc, as its colour is. The song list's "Played by" chip reads it too.
 */
export async function groupWhere(group: BandGroup, db: PrismaClient): Promise<Prisma.ShowWhereInput> {
  const bands = await db.band.findMany({ select: { id: true, slug: true, isHunterBand: true } });
  const ids = bands.filter((band) => bandGroup(band) === group).map((band) => band.id);
  const inGroup: Prisma.ShowWhereInput = { bandId: { in: ids } };
  return group === bandGroup(null) ? { OR: [inGroup, { bandId: null }] } : inGroup;
}

/** The IDs of the shows that match, in the list's sort: the show order, or the last change first. */
async function sortedIds(db: PrismaClient, where: Prisma.ShowWhereInput, sort: ShowSort): Promise<number[]> {
  if (sort !== "recent") return orderedShowIds(db, where, sort === "newest" ? "desc" : "asc");
  const rows = await db.show.findMany({ where, select: { id: true }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }] });
  return rows.map((row) => row.id);
}

/**
 * The `where` of the index: `base` holds the search and every filter but the year, which the year
 * links read; `where` adds the year. A show that runs into the new year is in both years (the
 * show-order module's `showsInYearWhere`).
 */
async function indexWhere(query: string, filter: ShowsFilter, db: PrismaClient): Promise<{ base: Prisma.ShowWhereInput; where: Prisma.ShowWhereInput }> {
  const base: Prisma.ShowWhereInput = { AND: [searchWhere(query), await filterWhere(filter, db)] };
  return { base, where: filter.year === undefined ? base : { AND: [base, showsInYearWhere(filter.year)] } };
}

/**
 * Every show of the index, in its order, over all its pages (HSA-516): a show's previous and next
 * links step through these, so they follow the index the show was opened from.
 */
export async function showIndexIds(query: string, sort: ShowSort, filter: ShowsFilter, db: PrismaClient = getPrisma()): Promise<number[]> {
  return sortedIds(db, (await indexWhere(query, filter, db)).where, sort);
}

async function filterNames(filter: ShowsFilter, db: PrismaClient): Promise<ShowListFilterNames> {
  const [place, band, work] = await Promise.all([
    filter.place === undefined ? null : db.place.findUnique({ where: { id: filter.place }, select: { names: { orderBy: { position: "asc" }, take: 1, select: { name: true } } } }),
    filter.band === undefined ? null : db.band.findUnique({ where: { id: filter.band }, select: { name: true } }),
    filter.work === undefined ? null : db.work.findUnique({ where: { id: filter.work }, select: { title: true } }),
  ]);
  return {
    place: filter.place !== undefined && place ? { id: filter.place, name: place.names[0]?.name ?? `Place ${filter.place}` } : null,
    band: filter.band !== undefined && band ? { id: filter.band, name: band.name } : null,
    work: filter.work !== undefined && work ? { id: filter.work, name: work.title } : null,
  };
}

/**
 * One page of shows in the one show order, oldest first by default (HSA-502). A plain query: no
 * trigram index work yet. A fixed number of queries (the order, the years, the shows, the sets with
 * their segment counts, the words documented, the citations, the band groups when a chip is on),
 * whatever the page holds.
 */
export async function listShows(
  query: string,
  page: number,
  db: PrismaClient = getPrisma(),
  sort: ShowSort = DEFAULT_SHOW_SORT,
  filter: ShowsFilter = {},
): Promise<ShowList> {
  const { base, where } = await indexWhere(query, filter, db);
  const [orderedIds, years] = await Promise.all([sortedIds(db, where, sort), orderedShowYears(db, base)]);
  const total = orderedIds.length;
  const { rows: pageIds, page: current, pages: pageCount } = cutPage(orderedIds, page, SHOWS_PER_PAGE);
  const found = await db.show.findMany({
    ...JOIN,
    where: { id: { in: pageIds } },
    select: {
      id: true,
      placeId: true,
      bandId: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateAsWritten: true,
      dateCertainty: true,
      timeLabel: true,
      scheduledTime: true,
      scheduledTimeCertainty: true,
      status: true,
      slug: true,
      entity: { select: { isPublic: true } },
      placeNameId: true,
      placeName: { select: { name: true } },
      place: { select: LATEST_PLACE_NAME },
      band: { select: { name: true, slug: true, isHunterBand: true } },
      showType: { select: { name: true } },
    },
  });
  const byId = new Map(found.map((show) => [show.id, show]));
  const shows = pageIds.map((id) => byId.get(id)!);
  const [sets, words, citations] = await Promise.all([
    db.set.findMany({ where: { showId: { in: pageIds } }, select: { showId: true, _count: { select: { segments: true } } } }),
    showWordsProgress(db, pageIds),
    showCitationCounts(db, pageIds),
  ]);
  const counts = new Map<number, { sets: number; segments: number }>();
  for (const set of sets) {
    const entry = counts.get(set.showId) ?? { sets: 0, segments: 0 };
    counts.set(set.showId, { sets: entry.sets + 1, segments: entry.segments + set._count.segments });
  }
  const rows = shows.map((show) => {
    const segmentCount = counts.get(show.id)?.segments ?? 0;
    const shown = publicMarkOf(show.entity);
    return {
      id: show.id,
      date: shortDate(show),
      time: timeText(show),
      placeName: chosenPlaceName(show),
      band: show.band?.name ?? null,
      placeId: show.placeId,
      bandId: show.bandId,
      showType: show.showType.name,
      setCount: counts.get(show.id)?.sets ?? 0,
      segmentCount,
      // The admin shows the show's own band, public or not, so the colour follows the band named in the row.
      theme: bandThemeClass(show.band),
      words: words.get(show.id) ?? { done: 0, of: 0 },
      citations: citations.get(show.id) ?? 0,
      tags: showIndexTags({
        dayUnknown: show.dateYear !== null && show.dateDay === null,
        dateCertainty: show.dateCertainty,
        status: show.status,
        hidden: !shown,
      }),
      publicHref: shown ? publicHref("Show", show.slug) : null,
    };
  });
  return { filters: await filterNames(filter, db), rows, total, page: current, pageCount, years };
}
