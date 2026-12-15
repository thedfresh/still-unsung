/**
 * Which name of a place the site shows (item 81): the names are in order, oldest first, by
 * position, and the last is the latest. The site shows it, and a show with no name of its own takes
 * it. The place editor's Names card says this in its note (`placeNamesNote`). No imports: the
 * admin's browser code reads it too.
 */
export const SHOWN_PLACE_NAME: "first" | "last" = "last";

/** The name the site shows, of a place's names in position order (`SHOWN_PLACE_NAME`); undefined for none. */
export function shownPlaceName<T>(names: readonly T[]): T | undefined {
  return SHOWN_PLACE_NAME === "last" ? names.at(-1) : names[0];
}
