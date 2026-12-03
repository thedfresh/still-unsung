import type { PrismaClient } from "@/generated/prisma/client";
import { foldName } from "@/lib/fold-name";
import { sortByName } from "@/lib/order/names";
import { visibleWhere, visibleWithin } from "@/lib/data/visibility";

/**
 * The text filters of the public show list: each finds the public records whose name holds the
 * folded text. Every read is a Prisma read through the visibility rule, and the match runs in
 * memory on the folded names (`foldName`: no case, accents, "&" or punctuation).
 */

export interface NameMatchRow {
  id: number;
  name: string;
  slug: string | null;
}

/** At most this many records match one text filter. */
export const MATCH_LIMIT = 20;

/** A public band, for the band chips and the text filter. */
export interface PublicBand {
  id: number;
  slug: string | null;
  name: string;
  displayName: string | null;
  isHunterBand: boolean;
}

/** Every public band, in the one name sort. One query. */
export async function publicBands(db: PrismaClient): Promise<PublicBand[]> {
  const bands = await db.band.findMany({
    where: visibleWhere("band"),
    select: { id: true, slug: true, name: true, displayName: true, isHunterBand: true },
  });
  return sortByName(bands, (band) => band.name);
}

const holds = (names: (string | null)[], text: string) => names.some((name) => name !== null && foldName(name).includes(text));

/**
 * Public works whose title or shown other names hold the folded text (item 142). Never the match
 * spellings (private) or the other names that are not shown: a match would tell which work they
 * belong to.
 */
export async function findWorks(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const works = await db.work.findMany({
    where: visibleWhere("work"),
    select: { id: true, title: true, slug: true, shownOtherNames: true },
  });
  const found = works.filter((work) => holds([work.title, ...work.shownOtherNames], text));
  return sortByName(found, (work) => work.title)
    .slice(0, MATCH_LIMIT)
    .map((work) => ({ id: work.id, name: work.title, slug: work.slug }));
}

/** Public places with a public name that holds the folded text, with their latest public name. */
export async function findPlaces(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const places = await db.place.findMany({
    where: visibleWhere("place"),
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      names: { where: visibleWithin("placeName", "place"), orderBy: { position: "asc" }, select: { name: true } },
    },
  });
  return places
    .filter((place) => holds(place.names.map((one) => one.name), text))
    .slice(0, MATCH_LIMIT)
    .map((place) => ({ id: place.id, name: place.names.at(-1)?.name ?? "", slug: place.slug }));
}

/** The bands (from `publicBands`) whose name or display name holds the folded text. */
export function findBands(bands: PublicBand[], text: string): NameMatchRow[] {
  return bands
    .filter((band) => holds([band.name, band.displayName], text))
    .slice(0, MATCH_LIMIT)
    .map((band) => ({ id: band.id, name: band.name, slug: band.slug }));
}

/** Public people whose name holds the folded text. Only the name: never a private field. */
export async function findPeople(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const people = await db.person.findMany({ where: visibleWhere("person"), select: { id: true, name: true, slug: true } });
  return sortByName(
    people.filter((person) => holds([person.name], text)),
    (person) => person.name,
  ).slice(0, MATCH_LIMIT);
}
