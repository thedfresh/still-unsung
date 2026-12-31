import type { PrismaClient } from "@/generated/prisma/client";
import { listedShowsOfEachWork } from "@/lib/data/counting";
import { listTitles } from "@/lib/data/labels";
import { nameToldApart, publicChain, tree } from "@/lib/data/places";
import { filterShows, showsOfEachWho } from "@/lib/data/shows/public-list";
import { personPageWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { sortByName } from "@/lib/order/names";
import type { PickKey } from "@/lib/shows/link-filters";
import { SHOW_PICK_WORDS } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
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

/** The bands and the people with a page, other than Hunter, each with the shows of the "who" filter. Two names that read alike say which is the band. */
async function whoCandidates(db: PrismaClient): Promise<Candidate[]> {
  const [all, people] = await Promise.all([
    filterShows(db, { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: null }),
    db.person.findMany({ where: personPageWhere(), select: { id: true, name: true, slug: true, key: true } }),
  ]);
  const named = people.filter((person) => person.slug !== null && person.key !== HUNTER_KEY);
  const { bands, people: ofPerson } = await showsOfEachWho(db, named.map((person) => person.id));
  const bandRows = [...all.bands.values()].filter((band) => band.slug !== null).map((band) => ({ id: band.id, slug: band.slug, label: band.displayName ?? band.name }));
  const personNames = new Set(named.map((person) => foldName(person.name)));
  const bandNames = new Set(bandRows.map((band) => foldName(band.label)));
  return [
    ...bandRows.map((band) => ({ value: `band:${band.slug}`, label: personNames.has(foldName(band.label)) ? SHOW_PICK_WORDS.asBand(band.label) : band.label, group: SHOW_PICK_WORDS.bands, shows: bands.get(band.id) ?? [] })),
    ...named.map((person) => ({ value: `person:${person.slug}`, label: bandNames.has(foldName(person.name)) ? SHOW_PICK_WORDS.asPerson(person.name) : person.name, group: SHOW_PICK_WORDS.people, shows: ofPerson.get(person.id) ?? [] })),
  ];
}

/** Every public place with a page, with the listed shows at it and at every place inside it. Two places of one name say the place they are in (`nameToldApart`). */
async function placeCandidates(db: PrismaClient): Promise<Candidate[]> {
  const [places, all] = await Promise.all([tree(db), filterShows(db, { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: null })]);
  const shows = new Map<number, number[]>();
  for (const show of all.shows) {
    if (show.placeId === null) continue;
    const own = places.byId.get(show.placeId);
    const chain = [...(own?.shown ? [show.placeId] : []), ...publicChain(places, show.placeId).map((place) => place.id)];
    for (const id of new Set(chain)) shows.set(id, [...(shows.get(id) ?? []), show.id]);
  }
  return [...shows].flatMap(([id, ids]) => {
    const place = places.byId.get(id);
    const label = nameToldApart(places, id);
    return place?.slug && label ? [{ value: place.slug, label, shows: ids }] : [];
  });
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

const CANDIDATES: Record<PickKey, (db: PrismaClient) => Promise<Candidate[]>> = { who: whoCandidates, place: placeCandidates, song: songCandidates };

/**
 * The names of one picker, by name, each with the shows it leaves among the address's other
 * filters. The picked name (the address's own value) is always offered, with its count.
 */
export async function showPickOptions(key: PickKey, query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<ShowPickOption[]> {
  const { filter } = await resolve({ ...query, [key]: "" }, db);
  const [{ shows }, candidates] = await Promise.all([filterShows(db, filter), CANDIDATES[key](db)]);
  const passing = new Set(shows.map((show) => show.id));
  const picked = query[key];
  const options = candidates.flatMap(({ shows: found, ...name }) => {
    let count = 0;
    for (const id of found) if (passing.has(id)) count += 1;
    return count > 0 || name.value === picked ? [{ ...name, count }] : [];
  });
  // The bands come before the people; inside a group, the names are in name order.
  const groupOrder = (option: ShowPickOption) => (option.group === SHOW_PICK_WORDS.people ? 1 : 0);
  return sortByName(options, (option) => option.label).sort((a, b) => groupOrder(a) - groupOrder(b));
}
