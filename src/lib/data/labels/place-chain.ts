import type { PrismaClient } from "@/generated/prisma/client";
import { ancestorsOf, currentName } from "@/lib/data/public/place-lines";
import { loadPlaceChainIds, loadPlaceLines } from "@/lib/data/public/place-queries";
import type { ChainPlace } from "./place-line";

/**
 * The public places above a place, nearest first, for `placeLine`. Two queries: the ids of the chain,
 * then the places. A private place is skipped and the walk goes on above it, so nothing private shows.
 * (The places module of architecture 2.7 will give the chain from one tree read; until then this is
 * the one reader of it for labels.)
 */
export async function placeChain(db: PrismaClient, placeId: number | null): Promise<ChainPlace[]> {
  if (placeId === null) return [];
  const ids = await loadPlaceChainIds(db, placeId);
  const rows = await loadPlaceLines(db, ids.map((row) => row.id));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const self = byId.get(placeId);
  if (!self) return [];
  return ancestorsOf(self, byId).flatMap((place) => {
    const name = currentName(place);
    return name === null ? [] : [{ name, slug: place.slug, kind: place.placeKind?.name ?? null }];
  });
}
