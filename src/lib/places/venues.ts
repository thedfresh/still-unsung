import { isVenueKind } from "@/lib/data/wording/places";
import { chainOf, type PlaceNode, type PlaceTree } from "./tree";

/**
 * The venues inside a town, region or country (HSA-676; drawing `SanFranciscoVenues`), the one rule
 * of a place page's "Venues" key fact, its Venue button and its links with no script. A venue is
 * listed once: a show in a room counts for its building (a campus, a park), the outermost venue
 * above the show and below the place. A town is no venue (`isVenueKind`). A private place, or one
 * with no page, is passed over. The place list (`/places`) differs: it has a row for each room too.
 * Pure: no database.
 */

/** What the rule reads of a place. */
export interface VenueNode extends PlaceNode {
  kind: string | null;
  slug: string | null;
  shown: boolean;
  name: string | null;
}

/** The venue that a show at place `at` counts for on the page of the place `root`; null when it was at no venue inside it. */
export function venueInside(places: PlaceTree<VenueNode>, at: number, root: number): number | null {
  const chain = [at, ...chainOf(places.parents, at).ids];
  const end = chain.indexOf(root);
  if (end < 0) return null;
  return (
    chain.slice(0, end).findLast((id) => {
      const place = places.byId.get(id);
      return place !== undefined && place.shown && place.name !== null && place.slug !== null && isVenueKind(place.kind);
    }) ?? null
  );
}

/** The shows of each venue inside `root`, by the venue's ID. A show at a room is its building's. */
export function showsByVenue(places: PlaceTree<VenueNode>, shows: readonly { showId: number; placeId: number | null }[], root: number): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const { showId, placeId } of shows) {
    const venue = placeId === null ? null : venueInside(places, placeId, root);
    if (venue !== null) out.set(venue, [...(out.get(venue) ?? []), showId]);
  }
  return out;
}
