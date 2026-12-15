import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PAGE_TEXT, visibleWhere } from "@/lib/data/visibility";
import { PUBLIC_MAIN_PLACE_NAME } from "@/lib/data/places/main-name";
import { JOIN, loadShowLines } from "./selects";

/**
 * The queries behind the public place pages (HSA-253). Each function is one query. Every select is
 * explicit and lists public fields only.
 *
 * The shows of a place are counted once, in the counting module (`src/lib/data/counting/`), and
 * rolled up the place tree by the places module (`src/lib/data/places/`, HSA-185). A show at a
 * private place counts nowhere (HSA-269).
 */

/** A place with its kind, its flag, its main-name mark and its public names, oldest name first (`PUBLIC_MAIN_PLACE_NAME`). */
const PLACE_LINE = {
  id: true,
  slug: true,
  parentId: true,
  placeKind: { select: { name: true } },
  ...ENTITY_FLAG,
  ...PUBLIC_MAIN_PLACE_NAME,
} as const;

/** The place page's own row, by slug. Null when no public place has the slug. */
export function loadPublicPlaceRow(db: PrismaClient, slug: string) {
  return db.place.findFirst({
    ...JOIN,
    where: { slug, ...visibleWhere("place") },
    select: { ...PLACE_LINE, ...PAGE_TEXT, updatedAt: true },
  });
}

/** Every place directly inside a place (or every top-level place, with `null`), public or not. */
export function loadChildPlaces(db: PrismaClient, parentId: number | null) {
  return db.place.findMany({ ...JOIN, where: { parentId }, orderBy: { id: "asc" }, select: PLACE_LINE });
}

/** Every place, for the flat list and its towns and regions. A few thousand rows at most. */
export function loadAllPlaces(db: PrismaClient) {
  return db.place.findMany({ ...JOIN, orderBy: { id: "asc" }, select: PLACE_LINE });
}

/** The date, name used and place of public shows, for a line that names and links a show. */
export const loadPlaceShowLabels = loadShowLines;

export type PlaceLineRow = Awaited<ReturnType<typeof loadAllPlaces>>[number];
export type PublicPlaceRowData = NonNullable<Awaited<ReturnType<typeof loadPublicPlaceRow>>>;
export type PlaceShowLabelRow = Awaited<ReturnType<typeof loadPlaceShowLabels>>[number];

/** True when a public place has this slug: one small query, for the proxy's 404. */
export async function publicPlaceExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.place.count({ where: { slug, ...visibleWhere("place") } })) > 0;
}

/** The address and last change of every public place with a slug, for the sitemap. */
export function loadPublicPlaceAddresses(db: PrismaClient) {
  return db.place.findMany({ where: { ...visibleWhere("place"), slug: { not: null } }, orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}
