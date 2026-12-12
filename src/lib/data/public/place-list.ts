import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { placeCounts, placeSpans, publicChain, townAndRegion, tree } from "@/lib/data/places";
import { holdsName } from "@/lib/data/search/fold";
import { placeList } from "@/lib/places/place-list";
import { isVenueKind } from "@/lib/data/wording";
import type { PlaceListQuery } from "@/lib/validation/place-list";
import { showLabelOf } from "@/lib/data/labels";
import { lineOf } from "./place-lines";
import { loadAllPlaces } from "./place-queries";
import { loadShowLines } from "./selects";
import type { PublicPlaceLink, PublicPlaceList, PublicPlaceRoot, PublicPlaceRow } from "./place-types";

/** The public places with all their public names, the place tree, and the shows counted at each place and inside it. Three queries. */
async function loadPlaceLookups(db: PrismaClient) {
  const [places, placeTree, counts] = await Promise.all([loadAllPlaces(db), tree(db), placeCounts(db)]);
  return { places, placeTree, totals: new Map([...counts].map(([id, count]) => [id, count.total])) };
}

/**
 * The place list (A4.1): every public venue with its town, its region, its count of shows and its
 * first and last show (HSA-489), and the countries above them. A fixed number of queries, whatever
 * the number of places: the places, the tree, the counts, the shows in order, and their labels.
 * The search matches every public name of the venue and the names of its town and region, folded
 * (no case, accents or punctuation). The page reads the list with no search: the browser applies
 * it, on each row's names, town and region (HSA-443). One table, most shows first, with no pages.
 */
export async function listPublicPlaces(query: PlaceListQuery, db: PrismaClient = getPrisma()): Promise<PublicPlaceList> {
  const [{ places, placeTree, totals }, spans] = await Promise.all([loadPlaceLookups(db), placeSpans(db)]);
  const venues = places.flatMap((place) => {
    const line = lineOf(place, totals);
    if (!line || line.shows === 0 || !isVenueKind(line.kind)) return [];
    const { town, region } = townAndRegion(placeTree, place.id);
    const searched = [...place.names.map((name) => name.name), town?.name ?? "", region?.name ?? ""];
    if (!holdsName(searched, query.q)) return [];
    const otherNames = place.names.map((name) => name.name).filter((name) => name !== line.name);
    // A venue with no public place above it is its own root (`rootLines`), so it heads its own group.
    return [{ place, line, town, region, otherNames: [...new Set(otherNames)], rootId: publicChain(placeTree, place.id).at(-1)?.id ?? place.id }];
  });
  const roots: PublicPlaceRoot[] = rootLines(places, placeTree, totals).map((line) => ({ ...line, firstAt: spans.get(line.id)?.firstAt ?? null, lastAt: spans.get(line.id)?.lastAt ?? null }));
  const showIds = [...new Set(venues.flatMap(({ place }) => {
    const span = spans.get(place.id);
    return span ? [span.first, span.last] : [];
  }))];
  const labels = new Map((await loadShowLines(db, showIds)).map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicPlaceRow[] = venues.map(({ place, line, town, region, otherNames, rootId }) => {
    const span = spans.get(place.id);
    return {
      ...line,
      town,
      region,
      otherNames,
      rootId,
      first: span ? (labels.get(span.first) ?? null) : null,
      last: span ? (labels.get(span.last) ?? null) : null,
      firstAt: span?.firstAt ?? null,
      lastAt: span?.lastAt ?? null,
    };
  });
  return placeList(rows, roots);
}

/** The public places with no public place above them (the countries), with a counted show inside them. */
function rootLines(places: Awaited<ReturnType<typeof loadAllPlaces>>, placeTree: Awaited<ReturnType<typeof tree>>, totals: Map<number, number>): PublicPlaceLink[] {
  return places
    .filter((place) => publicChain(placeTree, place.id).length === 0)
    .flatMap((place) => lineOf(place, totals) ?? [])
    .filter((line) => line.shows > 0);
}
