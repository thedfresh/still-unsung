import type { PrismaClient } from "@/generated/prisma/client";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { publicChain, tree, type TreePlace } from "@/lib/data/places";
import { treeOf, type PlaceTree } from "@/lib/places/tree";
import { placeLine, type ChainPlace, type PlaceLinePart } from "./place-line";
import { placeLineShowOf, showLabelOf, type PlaceLineShow, type ShowLabelFacts } from "./show-label";

// The reads behind a place line. This file reads the database, so it is imported by its own path.

/** The public places above a place, nearest first, from a tree already read. Empty for a place the tree lacks. */
function chainIn(places: PlaceTree<TreePlace>, placeId: number | null): ChainPlace[] {
  if (placeId === null || !places.byId.has(placeId)) return [];
  return publicChain(places, placeId).map((place) => ({ name: place.name, slug: place.slug, kind: place.kind }));
}

/**
 * The public places above a place, nearest first, for `placeLine`: from the place tree, read once
 * per request. A private place is skipped and the walk goes on above it, so nothing private shows.
 */
export async function placeChain(db: PrismaClient, placeId: number | null): Promise<ChainPlace[]> {
  if (placeId === null) return [];
  return chainIn(await tree(db), placeId);
}

/** The place line of each show, from a tree already read. Pure: the unit tests call it. */
export function placeLinesIn(places: PlaceTree<TreePlace>, shows: readonly PlaceLineShow[]): Map<number, PlaceLinePart[]> {
  return new Map(shows.map((show) => [show.id, placeLine(show.placeName, show.placeSlug, chainIn(places, show.placeId))]));
}

/**
 * The place line of each show in a list: "Venue, Town, ST". One read of the place tree for the
 * whole list (React `cache` shares it within a request), never a query per show.
 */
export async function placeLinesFor(db: PrismaClient, shows: readonly PlaceLineShow[]): Promise<Map<number, PlaceLinePart[]>> {
  // A list with no public place needs no read: every line is empty.
  const needsTree = shows.some((show) => show.placeName !== null && show.placeId !== null);
  return placeLinesIn(needsTree ? await tree(db) : treeOf<TreePlace>([]), shows);
}

/** The label of each show row (`showLabelOf`), each with its full place line: one read of the tree for the list. */
export async function showLabelsFor(db: PrismaClient, rows: readonly ShowLabelFacts[]): Promise<Map<number, PublicShowLabel>> {
  const lines = await placeLinesFor(db, rows.map(placeLineShowOf));
  return new Map(rows.map((row) => [row.id, showLabelOf(row, lines.get(row.id))]));
}
