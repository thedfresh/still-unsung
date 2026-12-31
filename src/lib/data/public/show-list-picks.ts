import type { PrismaClient } from "@/generated/prisma/client";
import { listedShowsOfEachWork } from "@/lib/data/counting";
import { listTitles } from "@/lib/data/labels";
import { nameToldApart, publicChain, tree } from "@/lib/data/places";
import { filterShows } from "@/lib/data/shows/public-list";
import { whoNames } from "@/lib/data/shows/who-names";
import { getPrisma } from "@/lib/db";
import { sortByName } from "@/lib/order/names";
import { showsByVenue } from "@/lib/places/venues";
import type { FixedRecord, PickKey } from "@/lib/shows/link-filters";
import { SHOW_PICK_WORDS } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { listedShowsOf } from "./record-shows";
import { resolve } from "./show-list";
import { publicWorksWithCredits } from "@/lib/data/labels/public-works";

/**
 * The names of the show list's pickers (HSA-679): Band or player, Place and Song. Each name has
 * the count of shows it leaves among every other filter of the address, the browser's too (Dates,
 * Kind of show, the switches), so the count is what the list shows after the pick. A name that
 * leaves no show is not offered, except the picked one: a pick never drops, and its list then
 * says that no show matches. The browser asks for one picker's names when it opens
 * (`/api/show-picks`), so no page carries them.
 */

/** One name of a picker, as the browser gets it: its value in the address, the name, its group, and its count. The shape of the pick lists' `PickOption`. */
export interface ShowPickOption {
  value: string;
  label: string;
  group?: string;
  count: number;
}

/** A name and the shows it finds, before the other filters count them. */
interface Candidate {
  value: string;
  label: string;
  group?: string;
  shows: ReadonlySet<number> | readonly number[];
}

/** Every public place with a page, with the shows at it and at every place inside it. */
async function placeCandidates(db: PrismaClient, all: boolean): Promise<Candidate[]> {
  const [places, list] = await Promise.all([tree(db), filterShows(db, { all, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: null })]);
  const shows = new Map<number, number[]>();
  for (const show of list.shows) {
    if (show.placeId === null) continue;
    const own = places.byId.get(show.placeId);
    const chain = [...(own?.shown ? [show.placeId] : []), ...publicChain(places, show.placeId).map((place) => place.id)];
    for (const id of new Set(chain)) shows.set(id, [...(shows.get(id) ?? []), show.id]);
  }
  return placeNames(places, shows);
}

/** Places as names of a picker, each with its shows. Two places of one name say the place they are in (`nameToldApart`). */
function placeNames(places: Awaited<ReturnType<typeof tree>>, shows: ReadonlyMap<number, readonly number[]>): Candidate[] {
  return [...shows].flatMap(([id, ids]) => {
    const place = places.byId.get(id);
    const label = nameToldApart(places, id);
    return place?.slug && label ? [{ value: place.slug, label, shows: ids }] : [];
  });
}

/** The venues inside the place of the page, by the page's own rule (`showsByVenue`), with the page's shows. */
async function venueCandidates(db: PrismaClient, slug: string, listed: readonly { showId: number; placeId: number | null }[]): Promise<Candidate[]> {
  const places = await tree(db);
  const root = [...places.byId.values()].find((place) => place.slug === slug);
  return root ? placeNames(places, showsByVenue(places, listed, root.id)) : [];
}

/** Every public song with a page that a listed show played, by its title in lists: two songs of one title say their writers (`listTitles`). */
async function songCandidates(db: PrismaClient): Promise<Candidate[]> {
  const [works, played] = await Promise.all([publicWorksWithCredits(db), listedShowsOfEachWork(db)]);
  const titles = listTitles(works);
  return works.flatMap((work) => {
    const shows = played.get(work.id);
    return work.slug && shows ? [{ value: work.slug, label: titles.get(work.id) ?? work.title, shows }] : [];
  });
}

/** Every name of a picker with its shows. `all`: the shows that weren't count too, as in the list. */
function candidatesOf(key: PickKey, all: boolean, db: PrismaClient): Promise<Candidate[]> {
  switch (key) {
    case "who":
      return whoNames(db, all);
    case "place":
      return placeCandidates(db, all);
    case "song":
      return songCandidates(db);
  }
}

/**
 * The names of one picker, most shows first (the drawing `ShowsPick`), each with the shows it leaves among the address's other
 * filters. The picked name (the address's own value) is always offered, with its count. On a record
 * page (`record`, HSA-676) only that record's listed shows count, and a town's, region's or
 * country's places are the venues inside it.
 */
export async function showPickOptions(key: PickKey, query: ShowListQuery, db: PrismaClient = getPrisma(), record: FixedRecord | null = null): Promise<ShowPickOption[]> {
  const [{ filter }, listed] = await Promise.all([resolve({ ...query, [key]: "" }, db), record && listedShowsOf(record, db)]);
  const names = record?.kind === "Place" && key === "place" ? venueCandidates(db, record.slug, listed ?? []) : candidatesOf(key, query.all, db);
  const [{ shows }, candidates] = await Promise.all([filterShows(db, filter), names]);
  const own = listed && new Set(listed.map((show) => show.showId));
  const passing = new Set(shows.flatMap((show) => (own === null || own.has(show.id) ? [show.id] : [])));
  const picked = query[key];
  const options = candidates.flatMap(({ shows: found, ...name }) => {
    let count = 0;
    for (const id of found) if (passing.has(id)) count += 1;
    return count > 0 || name.value === picked ? [{ ...name, count }] : [];
  });
  // The bands come before the people; inside a group, the most shows first, then by name.
  const groupOrder = (option: ShowPickOption) => (option.group === SHOW_PICK_WORDS.people ? 1 : 0);
  return sortByName(options, (option) => option.label).sort((a, b) => groupOrder(a) - groupOrder(b) || b.count - a.count);
}
