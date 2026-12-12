import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { placeCounts, publicChain, townAndRegion, tree } from "@/lib/data/places";
import { holdsName } from "@/lib/data/search/fold";
import { placesByShows } from "@/lib/places/place-list";
import { isVenueKind } from "@/lib/data/wording";
import type { PlaceListQuery } from "@/lib/validation/place-list";
import { compareNames } from "@/lib/order/names";
import { lineOf } from "./place-lines";
import { loadAllPlaces } from "./place-queries";
import type { PublicPlaceLink, PublicPlaceList, PublicPlaceRow } from "./place-types";

/** The public places with all their public names, the place tree, and the shows counted at each place and inside it. Three queries. */
async function loadPlaceLookups(db: PrismaClient) {
  const [places, placeTree, counts] = await Promise.all([loadAllPlaces(db), tree(db), placeCounts(db)]);
  return { places, placeTree, totals: new Map([...counts].map(([id, count]) => [id, count.total])) };
}

/**
 * The place list (A4.1): every public venue with its town, its region and its count of shows. Three
 * queries, whatever the number of places: the places, the tree, and the counts. The search matches
 * every public name of the venue and the names of its town and region, folded (no case, accents or
 * punctuation). The page reads the list with no search: the browser applies it, on each row's
 * names, town and region (HSA-443). One table, most shows first, with no pages.
 */
export async function listPublicPlaces(query: PlaceListQuery, db: PrismaClient = getPrisma()): Promise<PublicPlaceList> {
  const { places, placeTree, totals } = await loadPlaceLookups(db);
  const rows: PublicPlaceRow[] = places.flatMap((place) => {
    const line = lineOf(place, totals);
    if (!line || line.shows === 0 || !isVenueKind(line.kind)) return [];
    const { town, region } = townAndRegion(placeTree, place.id);
    const searched = [...place.names.map((name) => name.name), town?.name ?? "", region?.name ?? ""];
    if (!holdsName(searched, query.q)) return [];
    const otherNames = place.names.map((name) => name.name).filter((name) => name !== line.name);
    return [{ ...line, town, region, otherNames: [...new Set(otherNames)] }];
  });
  return placesByShows(rows);
}

/**
 * The top of the place tree: the public places with no public place above them (the countries),
 * each with its count of shows. A place with no counted show inside it is left out. The tree's lower levels are the places' own pages.
 */
export async function listPublicPlaceRoots(db: PrismaClient = getPrisma()): Promise<PublicPlaceLink[]> {
  const { places, placeTree, totals } = await loadPlaceLookups(db);
  return places
    .filter((place) => publicChain(placeTree, place.id).length === 0)
    .flatMap((place) => lineOf(place, totals) ?? [])
    .filter((line) => line.shows > 0)
    .sort((a, b) => b.shows - a.shows || compareNames(a.name, b.name));
}
