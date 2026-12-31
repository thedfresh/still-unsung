import type { TreePlace } from "@/lib/data/places";
import type { PublicPlaceRowData } from "./place-queries";
import type { PublicPlaceLink } from "./place-types";
import { mainPlaceNameOf } from "@/lib/data/labels/main-place-name";

/** The main public name of a place (`mainPlaceName`), or null when no name is public. */
export function currentName(row: Pick<PublicPlaceRowData, "names" | "mainNameId">): string | null {
  return mainPlaceNameOf(row);
}

/** A public place of the place tree (`isPublicPlace`; `publicChain` gives only those) as a line. `counts` holds the roll-up count of each place. */
export function treeLineOf(place: TreePlace & { name: string }, counts: Map<number, number>): PublicPlaceLink {
  return { id: place.id, slug: place.slug, name: place.name, kind: place.kind, shows: counts.get(place.id) ?? 0 };
}
