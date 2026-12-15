import { mainPlaceNameOf, type PlaceWithNames } from "@/lib/data/labels/main-place-name";
import { visibleWhere } from "@/lib/data/visibility/where";

/**
 * The reads of a place's main name (item 194). The rule itself is `mainPlaceName`
 * (`src/lib/data/labels/main-place-name.ts`); these only read what it needs, so no query picks a
 * name by its own order. The same rule in SQL is `mainNameSql` (`src/lib/data/search/place-name.ts`).
 */

const NAMES = { orderBy: { position: "asc" }, select: { id: true, name: true } } as const;

/** The names part, for a Prisma `include` (the mark is a column of the place, so it comes along). */
export const MAIN_NAME_NAMES = { names: NAMES } as const;

/** The mark and every name, for a Prisma `select` of a place: the admin's read, public or not. */
export const MAIN_PLACE_NAME = { mainNameId: true, names: NAMES } as const;

/** The mark and the public names, for a public page: a private name is never the label. */
export const PUBLIC_MAIN_PLACE_NAME = { mainNameId: true, names: { ...NAMES, where: visibleWhere("placeName") } } as const;

/** The main name of a place read with one of the selects above; null for no place or no name. */
export function mainNameOf(place: PlaceWithNames | null | undefined): string | null {
  return mainPlaceNameOf(place);
}
