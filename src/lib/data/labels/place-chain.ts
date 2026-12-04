import type { PrismaClient } from "@/generated/prisma/client";
import { publicChain, tree } from "@/lib/data/places";
import type { ChainPlace } from "./place-line";

/**
 * The public places above a place, nearest first, for `placeLine`: from the place tree, read once
 * per request. A private place is skipped and the walk goes on above it, so nothing private shows.
 */
export async function placeChain(db: PrismaClient, placeId: number | null): Promise<ChainPlace[]> {
  if (placeId === null) return [];
  const places = await tree(db);
  if (!places.byId.has(placeId)) return [];
  return publicChain(places, placeId).map((place) => ({ name: place.name, slug: place.slug, kind: place.kind }));
}
