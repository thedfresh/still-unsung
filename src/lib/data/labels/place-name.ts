import { isShown, publicName, type Shown } from "@/lib/data/visibility";

type Flagged = Shown;

/** What `placeNameUsed` reads from a show: select `placeNameId`, `placeName` (`NAMED`) and `place` (its flag and its latest public name). */
export interface ShowPlaceFacts {
  placeNameId: number | null;
  placeName: ({ name: string } & Flagged) | null;
  place: (Flagged & { names: { name: string }[] }) | null;
}

/**
 * The name of its place that a show used (item 81): the name the show carries, or, when it carries
 * none, the latest public name of its place (`names` holds that one name). Null when the place or the
 * name is not public, so a private name never shows. The one rule for every page.
 */
export function placeNameUsed(show: ShowPlaceFacts): string | null {
  if (show.placeNameId !== null) return publicName(show.placeName);
  return isShown(show.place) ? (show.place.names[0]?.name ?? null) : null;
}
