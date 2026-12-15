import { isShown, publicName, type Shown } from "@/lib/data/visibility";

type Flagged = Shown;

/** What `placeNameUsed` reads from a show: select `placeNameId`, `placeName` (`NAMED`) and `place` (its flag and its latest public name). */
export interface ShowPlaceFacts {
  placeNameId: number | null;
  placeName: ({ name: string } & Flagged) | null;
  place: (Flagged & { names: { name: string }[] }) | null;
}

/**
 * Which name of a place the site shows (item 81): the names are in order, oldest first, by
 * position, and the last is the latest. The site shows it, and a show with no name of its own takes
 * it. The place editor's Names card says this in its note (`placeNamesNote`).
 */
export const SHOWN_PLACE_NAME: "first" | "last" = "last";

/** The name the site shows, of a place's names in position order (`SHOWN_PLACE_NAME`); undefined for none. */
export function shownPlaceName<T>(names: readonly T[]): T | undefined {
  return SHOWN_PLACE_NAME === "last" ? names.at(-1) : names[0];
}

/** What `chosenPlaceName` reads from a show, with no flags: the admin sees every record. */
export interface ShowPlaceChoice {
  placeNameId: number | null;
  placeName: { name: string } | null;
  place: { names: { name: string }[] } | null;
}

/**
 * The choice of item 81, with no visibility: the name the show carries, or, when it carries none, the
 * latest name of its place (`names` holds that one name, the highest position). The admin uses it as it
 * is; `placeNameUsed` adds the rule for public pages.
 */
export function chosenPlaceName(show: ShowPlaceChoice): string | null {
  if (show.placeNameId !== null) return show.placeName?.name ?? null;
  return show.place?.names[0]?.name ?? null;
}

/**
 * The name of its place that a show used (item 81): the name the show carries, or, when it carries
 * none, the latest public name of its place. Null when the place or the name is not public, so the
 * name of a private place never shows. The one rule for every public page.
 */
export function placeNameUsed(show: ShowPlaceFacts): string | null {
  // A place name is private when its place is private, so the place must be shown in both cases.
  if (!isShown(show.place)) return null;
  if (show.placeNameId !== null) return publicName(show.placeName) === null ? null : chosenPlaceName(show);
  return chosenPlaceName(show);
}
