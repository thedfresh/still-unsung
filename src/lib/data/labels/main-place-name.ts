/**
 * The main name of a place (item 194, which changes item 81): the name the curator marked
 * (`Place.mainNameId`), else the latest name, the last by position. The main name is the place's
 * title on the site and in the admin, its address, and the name a new show gets. A show that
 * carries a name of its own keeps it. The place editor's Names card says which name it is, and why
 * (`placeNamesNote`). No imports: the admin's browser code reads it too.
 */

/** A name of a place as the rule reads it. A name not saved yet has no id. */
export interface MainNameCandidate {
  id: number | null;
}

/**
 * The main name among a place's names, given in position order, oldest first; undefined for none.
 * A list without the marked name (a private name left out of a public page) gives its latest name.
 */
export function mainPlaceName<T extends MainNameCandidate>(names: readonly T[], mainNameId: number | null | undefined): T | undefined {
  const marked = mainNameId == null ? undefined : names.find((name) => name.id === mainNameId);
  return marked ?? names.at(-1);
}

/** A place as read with its mark and its names in position order (`MAIN_PLACE_NAME`). */
export interface PlaceWithNames {
  mainNameId: number | null;
  names: readonly { id: number; name: string }[];
}

/** The main name of a read place as text; null for no place or no name. */
export function mainPlaceNameOf(place: PlaceWithNames | null | undefined): string | null {
  return place ? (mainPlaceName(place.names, place.mainNameId)?.name ?? null) : null;
}

/** True when the curator marked a name that is still among `names`: the main name is a choice, not the latest by default. */
export function isMarkedMainName(names: readonly MainNameCandidate[], mainNameId: number | null | undefined): boolean {
  return mainNameId != null && names.some((name) => name.id === mainNameId);
}
