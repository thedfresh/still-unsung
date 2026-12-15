import type { TreePlace } from "@/lib/data/places";
import type { PlaceLineRow } from "./place-queries";
import type { PublicPlaceLink } from "./place-types";
import { isShown } from "@/lib/data/visibility";
import { mainPlaceNameOf } from "@/lib/data/labels/main-place-name";

/** The main public name of a place (`mainPlaceName`), or null when no name is public. */
export function currentName(row: Pick<PlaceLineRow, "names" | "mainNameId">): string | null {
  return mainPlaceNameOf(row);
}

/**
 * A place as a line: its main public name, kind and count. Null when the place is private or has
 * no public name, so a private place never shows. `counts` holds the roll-up count of each place.
 */
export function lineOf(row: PlaceLineRow, counts: Map<number, number>): PublicPlaceLink | null {
  const name = currentName(row);
  if (!isShown(row) || name === null) return null;
  return { id: row.id, slug: row.slug, name, kind: row.placeKind?.name ?? null, shows: counts.get(row.id) ?? 0 };
}

/** A public place of the place tree (`publicChain` gives only those) as a line, the same as `lineOf`. */
export function treeLineOf(place: TreePlace & { name: string }, counts: Map<number, number>): PublicPlaceLink {
  return { id: place.id, slug: place.slug, name: place.name, kind: place.kind, shows: counts.get(place.id) ?? 0 };
}
