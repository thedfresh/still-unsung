import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";
import { publicHref } from "@/lib/record-links";
import { parsePeriod } from "@/lib/shows/period";
import { parseMonthDay } from "@/lib/shows/show-list";
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { countByGroup, countByYear, filterShows, flagsOfShows, showYears, type ShowListFilter } from "@/lib/data/shows/public-list";
import { serverQueryOf } from "@/lib/shows/show-filters";
import { findPlaces, findWho, findWorks, type NameMatchRow } from "@/lib/data/shows/public-list-find";
import { allCards, getShowCards } from "./cards";
import type { PublicShowIndex, PublicShowList, ShowListMatch, BandChip, BrowserShowList } from "./show-list-types";

const match = (kind: ShowListMatch["kind"], type: string) => (row: NameMatchRow): ShowListMatch => ({
  kind,
  name: row.name,
  href: publicHref(type, row.slug),
});

interface Resolved {
  filter: ShowListFilter;
  matches: ShowListMatch[];
  unmatched: PublicShowList["unmatched"];
}

/** Turn the query into IDs and parts: the text filters find their records first. */
async function resolve(query: ShowListQuery, db: PrismaClient): Promise<Resolved> {
  const period = query.date ? parsePeriod(query.date) : null;
  const on = query.on ? parseMonthDay(query.on) : null;
  const text = { song: foldName(query.song), place: foldName(query.place), who: foldName(query.who) };
  const [works, places, who] = await Promise.all([
    text.song ? findWorks(db, text.song) : null,
    text.place ? findPlaces(db, text.place) : null,
    text.who ? findWho(db, text.who) : null,
  ]);
  const people = who?.people ?? null;
  const matchedBands = who?.bands ?? null;
  const unmatched: PublicShowList["unmatched"] = [];
  if (works?.length === 0) unmatched.push("song");
  if (places?.length === 0) unmatched.push("place");
  if (matchedBands?.length === 0 && people?.length === 0) unmatched.push("who");
  return {
    filter: {
      all: query.all,
      // A date the list cannot read matches no show, rather than every show.
      date: period ? { from: period.from, to: period.to } : query.date ? "never" : null,
      onDay: on,
      placeIds: places ? places.map((row) => row.id) : null,
      workIds: works ? works.map((row) => row.id) : null,
      who: matchedBands && people ? { bandIds: matchedBands.map((row) => row.id), personIds: people.map((row) => row.id) } : null,
      bands: query.band.length > 0 ? query.band : null,
      leaveOut: { studio: !query.studio, interviews: !query.interviews },
      withRecording: query.rec,
      withSetlist: query.setlist,
    },
    matches: [
      ...(works ?? []).map(match("song", "Work")),
      ...(places ?? []).map(match("place", "Place")),
      ...(matchedBands ?? []).map(match("band", "Band")),
      ...(people ?? []).map(match("person", "Person")),
    ],
    unmatched,
  };
}

/** Every year with a listed public show (item 189): each has a year page (D1), for the sitemap. */
export function listPublicShowYears(db: PrismaClient = getPrisma()): Promise<number[]> {
  return showYears(db);
}

/** The six band-group chips with the shows each lists, in the groups' order. */
function bandChips(counts: Map<BandGroup, number>, chosen: readonly BandGroup[]): BandChip[] {
  return BAND_GROUPS.map((group) => ({ value: group, label: BAND_GROUP_LABELS[group], count: counts.get(group) ?? 0, chosen: chosen.includes(group) }));
}

/**
 * The shows index: every listed show (item 189) as a card in date order, with no paging; each year with
 * its number of shows, for the jump links; and the six band-group chips with their counts. With a
 * group chosen, the cards, years and counts are for that group. A count is what the year's page
 * lists under the same choice. The chip counts add up to "All bands". The cards load only with
 * `options.cards`: the home page reads the years alone.
 */
export async function listPublicShowIndex(query: Pick<ShowListQuery, "band">, db: PrismaClient = getPrisma(), options: { cards?: boolean } = {}): Promise<PublicShowIndex> {
  const filter = { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: query.band.length > 0 ? query.band : null };
  const { shows, beforeBands, bands } = await filterShows(db, filter);
  const years = countByYear(shows);
  return {
    years,
    total: shows.length,
    datedTotal: years.reduce((sum, one) => sum + one.count, 0),
    cards: options.cards ? await getShowCards(shows.map((show) => show.id), db, { batched: true }) : [],
    chips: bandChips(countByGroup(beforeBands, bands), query.band),
    allBands: beforeBands.length,
  };
}

/**
 * The show list (A2.1 to A2.6): the shows that pass every filter, in date order, every one as a
 * card with no pages (HSA-557), and the band chips with their counts. The filter runs in memory on the show index
 * (`src/lib/data/shows/public-list.ts`); a fixed number of queries, whatever the number of shows.
 */
export async function listPublicShows(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<PublicShowList> {
  const { filter, matches, unmatched } = await resolve(query, db);
  const { shows, beforeBands, years, span, bands } = await filterShows(db, filter);
  const chipList = bandChips(countByGroup(beforeBands, bands), query.band);
  return {
    total: shows.length,
    cards: await allCards(shows.map((row) => row.id), db),
    years,
    span,
    chips: chipList,
    allBands: beforeBands.length,
    matches,
    unmatched,
  };
}

/**
 * The shows page's list (HSA-591): every show the address's server filters allow (a song, a band
 * or person, a place, a day of the year, a date that is not a range of years, the shows that
 * weren't), each as a card, with the facts the browser filters compare (`flagsOfShows`). The
 * page's Years, Band and switches then filter in the browser (`src/lib/shows/show-filters.ts`).
 */
export async function listShowsForBrowser(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<BrowserShowList> {
  const { filter, matches, unmatched } = await resolve(serverQueryOf(query), db);
  const { shows, span, bands } = await filterShows(db, filter);
  const [flags, cards] = await Promise.all([flagsOfShows(db, shows, bands), allCards(shows.map((row) => row.id), db)]);
  return { cards, flags, span, matches, unmatched };
}
