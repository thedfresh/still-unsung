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
import { chainOf, rollUp, spansOf } from "@/lib/places/tree";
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
  const seen = new Map<string, { name: string; within: string | null }>();
  for (const venue of venues) {
    const place = venue.above[pick];
    // The place a town or a state is in: its region, else its country.
    const within = [venue.above.state, venue.above.country].find((one) => one !== null && one.id !== place?.id)?.name ?? null;
    if (place?.slug) seen.set(place.slug, { name: place.name, within });
  }
  const names = [...seen].map(([value, one]) => ({ value, ...one }));
  // Two places of one name read alike: each takes the place it is in, "Portland, OR" (HSA-673).
  const twice = new Set(names.filter((one, i) => names.findIndex((other) => other.name === one.name) !== i).map((one) => one.name));
  return sortByName(
    names.map(({ value, name, within }) => ({ value, label: twice.has(name) && within ? `${name}, ${within}` : name })),
    (name) => name.label,
  );
}

/**
 * The names of a pill with their counts (HSA-673): each name with the venues it leaves among the
 * other picks. A name that leaves no venue is not offered, but the picked name always is, so its
 * button keeps it.
 */
function withCounts(names: readonly PlaceListName[], counts: ReadonlyMap<string, number>, picked: string | null): PlaceListName[] {
  return names.flatMap((name) => {
    const count = counts.get(name.value) ?? 0;
    return count > 0 || name.value === picked ? [{ value: name.value, label: name.label, group: name.group, count }] : [];
  });
}

/** How many venues each name leaves: `nameOf` gives the names a venue counts for. */
function countBy(venues: readonly Venue[], nameOf: (venue: Venue) => readonly (string | null | undefined)[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const venue of venues) for (const name of new Set(nameOf(venue))) if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}

/**
 * The place list (A4.1, HSA-673): every public venue with a counted show, with its town, its count
 * of shows and its first and last show, most shows first. Four pills pick a name from a list
 * (user, 2026-12-30): Country, State, Town, and "Band or player". The address holds a place's slug,
 * or "band:" or "person:" and the slug. A value counts when it is one of all the names of its pill,
 * with no other pill applied; any other value is no filter. So a pick never drops when a second
 * pick leaves it no venue: the list is then empty. With a band or a person picked, a venue's numbers
 * are the shows the show list's filter gives that name. Each name has the count of venues it
 * leaves among the other pills, "Band or player" too.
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
  // Every venue with a counted show, with no pill applied: the names of the place pills come from them.
  const everyVenue = venuesOf(places, placeTree, new Map([...counts].map(([id, count]) => [id, count.total])));
  const venues = picked ? venuesOf(places, placeTree, totals) : everyVenue;
  // A pick applies when it is one of all the names of its pill, whatever the other pills hold; any other value is no filter.
  const all = Object.fromEntries(PLACE_PICKS.map((pick) => [pick, placeNames(everyVenue, pick)])) as Record<PlacePick, PlaceListName[]>;
  const chosen = Object.fromEntries(PLACE_PICKS.map((pick) => [pick, all[pick].some((name) => name.value === query[pick]) ? query[pick] : null])) as Record<PlacePick, string | null>;
  const passes = (venue: Venue, but?: PlacePick) => PLACE_PICKS.every((pick) => pick === but || chosen[pick] === null || venue.above[pick]?.slug === chosen[pick]);
  // The count beside a name of "Band or player": the venues of its shows that the place pills leave.
  const placed = new Set(everyVenue.filter((venue) => passes(venue)).map((venue) => venue.row.id));
  const placeOf = new Map(atPlaces.map((one) => [one.showId, one.placeId]));
  const venuesOfWho = new Map(who.map((name) => {
    const ids = new Set<number>();
    for (const showId of name.shows) {
      const at = placeOf.get(showId);
      if (at !== undefined) for (const id of [at, ...chainOf(placeTree.parents, at).ids]) if (placed.has(id)) ids.add(id);
    }
    return [name.value, ids.size];
  }));
  const placeCountsOf = (pick: PlacePick) => withCounts(all[pick], countBy(venues.filter((venue) => passes(venue, pick)), (venue) => [venue.above[pick]?.slug]), chosen[pick]);
  const names = {
    country: placeCountsOf("country"),
    state: placeCountsOf("state"),
    town: placeCountsOf("town"),
    with: withCounts(who, venuesOfWho, picked?.value ?? null),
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
