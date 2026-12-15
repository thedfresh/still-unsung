import { isShown, publicName, type Shown } from "@/lib/data/visibility";
import { mainPlaceNameOf, type PlaceWithNames } from "./main-place-name";

type Flagged = Shown;

/** What `placeNameUsed` reads from a show: select `placeNameId`, `placeName` (`NAMED`) and `place` (its flag, its mark and its public names: `PUBLIC_MAIN_PLACE_NAME`). */
export interface ShowPlaceFacts {
  placeNameId: number | null;
  placeName: ({ name: string } & Flagged) | null;
  place: (Flagged & PlaceWithNames) | null;
}

/** What `chosenPlaceName` reads from a show, with no flags: the admin sees every record. */
export interface ShowPlaceChoice {
  placeNameId: number | null;
  placeName: { name: string } | null;
  place: PlaceWithNames | null;
}

/**
 * The choice of items 81 and 194, with no visibility: the name the show carries, or, when it carries
 * none, the main name of its place (`mainPlaceName`). The admin uses it as it is; `placeNameUsed`
 * adds the rule for public pages.
 */
export function chosenPlaceName(show: ShowPlaceChoice): string | null {
  if (show.placeNameId !== null) return show.placeName?.name ?? null;
  return mainPlaceNameOf(show.place);
}

/**
 * The name of its place that a show used (item 81): the name the show carries, or, when it carries
 * none, the main public name of its place. Null when the place or the name is not public, so the
 * name of a private place never shows. The one rule for every public page.
 */
export function placeNameUsed(show: ShowPlaceFacts): string | null {
  // A place name is private when its place is private, so the place must be shown in both cases.
  if (!isShown(show.place)) return null;
  if (show.placeNameId !== null) return publicName(show.placeName) === null ? null : chosenPlaceName(show);
  return chosenPlaceName(show);
}
