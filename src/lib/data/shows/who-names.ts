import type { PrismaClient } from "@/generated/prisma/client";
import { performerPageWhere, personPageWhere } from "@/lib/data/visibility";
import { foldName } from "@/lib/fold-name";
import { sortByName } from "@/lib/order/names";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { SHOW_PICK_WORDS } from "@/lib/shows/show-list";
import { showsOfEachWho } from "./public-list";
import { publicBands } from "./public-list-find";

/** A name of a "Band or player" list: its value in an address, its label, its group, and the shows it finds. */
export interface WhoName {
  value: string;
  label: string;
  group: string;
  shows: ReadonlySet<number>;
}

/**
 * The names a "Band or player" button offers, for the show list and the place list (HSA-673,
 * HSA-679): the public bands, then the people with a page other than Hunter, each in name order
 * with the shows the show list's "who" filter gives it (`showsOfEachWho`). A band and a person
 * whose names read alike say which each is. With `all`, the shows that weren't count too.
 */
export function whoNames(db: PrismaClient, all = false): Promise<WhoName[]> {
  return namesOf(db, all, false);
}

/**
 * The names of `whoNames` that find a listed show, for the place list. A person's shows come from
 * the public lineup, which gives a page, so the cheap page rule is enough (`performerPageWhere`).
 * Only these names are told apart: a name with no listed show marks no other.
 */
export function whoNamesWithShows(db: PrismaClient): Promise<WhoName[]> {
  return namesOf(db, false, true);
}

async function namesOf(db: PrismaClient, all: boolean, withShows: boolean): Promise<WhoName[]> {
  const [bands, people] = await Promise.all([publicBands(db), db.person.findMany({ where: withShows ? performerPageWhere() : personPageWhere(), select: { id: true, name: true, slug: true, key: true } })]);
  const allGroups = bands.filter((band) => band.slug !== null).map((band) => ({ id: band.id, slug: band.slug, name: band.displayName ?? band.name }));
  const allPlayers = people.filter((person) => person.slug !== null && person.key !== HUNTER_KEY);
  const shows = await showsOfEachWho(db, allPlayers.map((person) => person.id), all);
  const listed = (one: { id: number }, of: ReadonlyMap<number, ReadonlySet<number>>) => !withShows || (of.get(one.id)?.size ?? 0) > 0;
  const groups = allGroups.filter((band) => listed(band, shows.bands));
  const players = allPlayers.filter((person) => listed(person, shows.people));
  const bandNames = new Set(groups.map((band) => foldName(band.name)));
  const playerNames = new Set(players.map((person) => foldName(person.name)));
  return [
    ...sortByName(groups, (band) => band.name).map((band) => ({ value: `band:${band.slug}`, label: playerNames.has(foldName(band.name)) ? SHOW_PICK_WORDS.asBand(band.name) : band.name, group: SHOW_PICK_WORDS.bands, shows: shows.bands.get(band.id) ?? new Set<number>() })),
    ...sortByName(players, (person) => person.name).map((person) => ({ value: `person:${person.slug}`, label: bandNames.has(foldName(person.name)) ? SHOW_PICK_WORDS.asPerson(person.name) : person.name, group: SHOW_PICK_WORDS.people, shows: shows.people.get(person.id) ?? new Set<number>() })),
  ];
}
