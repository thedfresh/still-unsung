import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { sortByName } from "@/lib/order/names";
import { matchNames, type NameKind } from "@/lib/data/search/names";
import { bandPageWhere, visibleWhere } from "@/lib/data/visibility";

/**
 * The text filters of the public show list: each finds the public records whose name holds the
 * text, on the one name rule of the search module (`matchNames`, scope `shown`). A work matches by
 * its title and the other names it shows, never by a match spelling or a hidden name: a match would
 * tell which work they belong to (item 142).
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

async function readPublicBands(db: PrismaClient): Promise<readonly PublicBand[]> {
  const [bands, paged] = await Promise.all([
    db.band.findMany({ where: visibleWhere("band"), select: { id: true, slug: true, name: true, displayName: true, isHunterBand: true } }),
    db.band.findMany({ where: bandPageWhere(), select: { id: true } }),
  ]);
  const withPage = new Set(paged.map((band) => band.id));
  return sortByName(bands.map((band) => ({ ...band, slug: withPage.has(band.id) ? band.slug : null })), (band) => band.name);
}

const bandsOnce = cache(readPublicBands);

/** Every public band, in the one name sort, read once per request. The slug is null for a band with no page (`bandPageWhere`). Two queries. */
export function publicBands(db: PrismaClient): Promise<readonly PublicBand[]> {
  return bandsOnce(db);
}

/** Hits of every kind read in one query, so a filter with two kinds costs one query. */
const READ_LIMIT = 1000;

async function findKinds(db: PrismaClient, kinds: NameKind[], text: string): Promise<Map<NameKind, NameMatchRow[]>> {
  const hits = await matchNames(db, { text, kinds, viewer: "public", scope: "shown", limit: READ_LIMIT, order: "name" });
  return new Map(
    kinds.map((kind) => [kind, hits.filter((hit) => hit.kind === kind).slice(0, MATCH_LIMIT).map((hit) => ({ id: hit.id, name: hit.label, slug: hit.slug }))]),
  );
}

async function findNamed(db: PrismaClient, kind: NameKind, text: string): Promise<NameMatchRow[]> {
  return (await findKinds(db, [kind], text)).get(kind) ?? [];
}

/** Public people and bands whose name holds the text, in one query: the show list's "who" filter. */
export async function findWho(db: PrismaClient, text: string): Promise<{ people: NameMatchRow[]; bands: NameMatchRow[] }> {
  const found = await findKinds(db, ["person", "band"], text);
  return { people: found.get("person") ?? [], bands: found.get("band") ?? [] };
}

/** Public works whose title or shown other names hold the text, in the one name sort. */
export const findWorks = (db: PrismaClient, text: string) => findNamed(db, "work", text);

/** Public places with a public name that holds the text, with their latest public name. */
export const findPlaces = (db: PrismaClient, text: string) => findNamed(db, "place", text);

