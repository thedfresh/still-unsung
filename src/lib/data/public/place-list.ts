import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { countedShowsAtPlaces } from "@/lib/data/counting";
import { placeCounts, publicChain, townAndRegion, tree, type PlaceTree, type TreePlace } from "@/lib/data/places";
import { holdsName } from "@/lib/data/search/fold";
import { publicBands } from "@/lib/data/shows/public-list-find";
import { showsOfEachWho } from "@/lib/data/shows/public-list";
import { personPageWhere } from "@/lib/data/visibility";
import { isVenueKind } from "@/lib/data/wording";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { sortByName } from "@/lib/order/names";
import { rollUp, spansOf } from "@/lib/places/tree";
import { placeList } from "@/lib/places/place-list";
import type { PlaceListQuery } from "@/lib/validation/place-list";
import { showLabelOf } from "@/lib/data/labels";
import { lineOf } from "./place-lines";
import { loadAllPlaces } from "./place-queries";
import { loadShowLines } from "./selects";
import type { PlaceListName, PublicPlaceList, PublicPlaceRef, PublicPlaceRow } from "./place-types";

/** The pills of the place list that pick a place above a venue. */
const PLACE_PICKS = ["country", "state", "town"] as const;
type PlacePick = (typeof PLACE_PICKS)[number];

/** A name of the "Band or player" pill, with the counted shows at a public place it finds. */
interface WhoPick extends PlaceListName {
  shows: ReadonlySet<number>;
}

/**
 * The names of the "Band or player" pill (HSA-673): the public bands, then the people with a page
 * other than Hunter, each with the shows the show list's "who" filter gives it (`showsOfEachWho`).
 * Only names with a counted show at a public place are offered, so every name finds a venue.
 */
async function whoPicks(db: PrismaClient, atPlaces: ReadonlySet<number>): Promise<WhoPick[]> {
  const [bands, people] = await Promise.all([publicBands(db), db.person.findMany({ where: personPageWhere(), select: { id: true, name: true, slug: true, key: true } })]);
  const named = sortByName(people.filter((person) => person.slug !== null && person.key !== HUNTER_KEY), (person) => person.name);
  const shows = await showsOfEachWho(db, named.map((person) => person.id));
  const found = (ids: ReadonlySet<number> | undefined) => new Set([...(ids ?? [])].filter((id) => atPlaces.has(id)));
  const picks: WhoPick[] = [
    ...sortByName(bands.filter((band) => band.slug !== null), (band) => band.displayName ?? band.name).map((band) => ({ value: `band:${band.slug}`, label: band.displayName ?? band.name, group: "Bands", shows: found(shows.bands.get(band.id)) })),
    ...named.map((person) => ({ value: `person:${person.slug}`, label: person.name, group: "People", shows: found(shows.people.get(person.id)) })),
  ];
  return picks.filter((pick) => pick.shows.size > 0);
}

/** A venue of the list before its pills apply: its line, its places above, and its other names. */
interface Venue {
  row: Omit<PublicPlaceRow, "first" | "last" | "firstAt" | "lastAt">;
  above: Record<PlacePick, PublicPlaceRef | null>;
  searched: string[];
}

/** The venues with a counted show (`counts`), each with its town, region and country. */
function venuesOf(places: Awaited<ReturnType<typeof loadAllPlaces>>, placeTree: PlaceTree<TreePlace>, counts: Map<number, number>): Venue[] {
  return places.flatMap((place) => {
    const line = lineOf(place, counts);
    if (!line || line.shows === 0 || !isVenueKind(line.kind)) return [];
    const { town, region } = townAndRegion(placeTree, place.id);
    const top = publicChain(placeTree, place.id).at(-1);
    const otherNames = [...new Set(place.names.map((name) => name.name).filter((name) => name !== line.name))];
    // A venue with no public place above it is its own root, and has no country to pick.
    const country = top && top.id !== town?.id && top.id !== region?.id ? { id: top.id, name: top.name, slug: top.slug } : null;
    return [{ row: { ...line, town, region, otherNames, rootId: top?.id ?? place.id }, above: { country, state: region, town }, searched: [...place.names.map((name) => name.name), town?.name ?? "", region?.name ?? ""] }];
  });
}

/** The names a place pill offers: the places of that level above the venues, by name; only those with a page. */
function placeNames(venues: readonly Venue[], pick: PlacePick): PlaceListName[] {
  const seen = new Map<string, string>();
  for (const venue of venues) {
    const place = venue.above[pick];
    if (place?.slug) seen.set(place.slug, place.name);
  }
  return sortByName([...seen].map(([value, label]) => ({ value, label })), (name) => name.label);
}

/**
 * The place list (A4.1, HSA-673): every public venue with a counted show, with its town, its count
 * of shows and its first and last show, most shows first. Four pills pick a name from a list
 * (user, 2026-12-30): Country, State, Town, and "Band or player". The address holds a place's slug,
 * or "band:" or "person:" and the slug; a value that is not in the list is no filter. With a band
 * or a person picked, a venue's numbers are the shows the show list's filter gives that name. The
 * names of each place pill follow the other pills.
 *
 * The search matches every public name of the venue and the names of its town and region, folded.
 * The page reads the list with no search: the browser applies it (HSA-443). A fixed number of
 * queries, whatever the number of places.
 */
export async function listPublicPlaces(query: PlaceListQuery, db: PrismaClient = getPrisma()): Promise<PublicPlaceList> {
  const [places, placeTree, counts, atPlaces] = await Promise.all([loadAllPlaces(db), tree(db), placeCounts(db), countedShowsAtPlaces(db)]);
  const who = await whoPicks(db, new Set(atPlaces.map((one) => one.showId)));
  const picked = who.find((name) => name.value === query.with);
  const shows = picked ? atPlaces.filter((one) => picked.shows.has(one.showId)) : atPlaces;
  const perPlace = new Map<number, number>();
  for (const one of shows) perPlace.set(one.placeId, (perPlace.get(one.placeId) ?? 0) + 1);
  // With no name picked, the counts are the place module's (`placeCounts`); with one, the same roll-up of the shows it finds.
  const totals = new Map([...(picked ? rollUp(perPlace, placeTree) : counts)].map(([id, count]) => [id, count.total]));
  const spans = spansOf(shows, placeTree);
  const venues = venuesOf(places, placeTree, totals);
  // A pick applies only when it is a name of its pill; any other value is no filter.
  const known = Object.fromEntries(PLACE_PICKS.map((pick) => [pick, new Set(placeNames(venues, pick).map((name) => name.value))])) as Record<PlacePick, Set<string>>;
  const passes = (venue: Venue, but?: PlacePick) => PLACE_PICKS.every((pick) => pick === but || !known[pick].has(query[pick]) || venue.above[pick]?.slug === query[pick]);
  const names = {
    country: placeNames(venues.filter((venue) => passes(venue, "country")), "country"),
    state: placeNames(venues.filter((venue) => passes(venue, "state")), "state"),
    town: placeNames(venues.filter((venue) => passes(venue, "town")), "town"),
    with: who.map(({ value, label, group }) => ({ value, label, group })),
  };
  const listed = venues.filter((venue) => passes(venue) && holdsName(venue.searched, query.q));
  const showIds = [...new Set(listed.flatMap(({ row }) => {
    const span = spans.get(row.id);
    return span ? [span.first, span.last] : [];
  }))];
  const labels = new Map((await loadShowLines(db, showIds)).map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicPlaceRow[] = listed.map(({ row }) => {
    const span = spans.get(row.id);
    return {
      ...row,
      first: span ? (labels.get(span.first) ?? null) : null,
      last: span ? (labels.get(span.last) ?? null) : null,
      firstAt: span?.firstAt ?? null,
      lastAt: span?.lastAt ?? null,
    };
  });
  return placeList(rows, names);
}
