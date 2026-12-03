import { slugify, type ShowCity } from "./slugs.ts";

/**
 * What a show's place gives its slug on a tie (HSA-299, architecture 2.6): the venue (the show's
 * own place) and the city with its region, found in the place chain. Pure: the caller says how to
 * read a place, so the save reads the database and the import reads a map.
 */

export interface PlaceStep {
  slug: string | null;
  /** The place's latest public name. The venue suffix of a show is this name slugged. */
  name: string | null;
  parentId: number | null;
  /** The name of the place's kind: "city", "village", "region", "hall" … */
  kind: string | null;
}

export interface ShowPlaceFacts {
  venue: string | null;
  city: ShowCity | null;
}

/** The nearest city or village (the place itself counts), and the nearest region above it. */
export async function showPlaceFacts(placeId: number | null, read: (id: number) => PlaceStep | undefined | Promise<PlaceStep | undefined>): Promise<ShowPlaceFacts> {
  let venue: string | null = null;
  let city: string | null = null;
  let region: string | null = null;
  const seen = new Set<number>();
  for (let id = placeId; id !== null && !seen.has(id); ) {
    seen.add(id);
    const step = await read(id);
    if (!step) break;
    if (id === placeId) venue = slugify(step.name ?? "") || null;
    if (city === null && (step.kind === "city" || step.kind === "village")) city = step.slug;
    if (city !== null && region === null && step.kind === "region") region = step.slug;
    id = step.parentId;
  }
  return { venue, city: city === null ? null : { slug: city, region } };
}
