import { isTownKind } from "@/lib/places/place-words";
import type { PlaceLineRow } from "./place-queries";
import type { PublicPlaceLink } from "./place-types";
import { isShown } from "@/lib/data/visibility";

/** The latest public name of a place (the highest position), or null when no name is public. */
export function currentName(row: Pick<PlaceLineRow, "names">): string | null {
  return row.names.at(-1)?.name ?? null;
}

/**
 * A place as a line: its latest public name, kind and count. Null when the place is private or has
 * no public name, so a private place never shows. `counts` holds the roll-up count of each place.
 */
export function lineOf(row: PlaceLineRow, counts: Map<number, number>): PublicPlaceLink | null {
  const name = currentName(row);
  if (!isShown(row) || name === null) return null;
  return { id: row.id, slug: row.slug, name, kind: row.placeKind?.name ?? null, shows: counts.get(row.id) ?? 0 };
}

/** The public places above a place, nearest first. A private place is skipped; the walk goes on above it. */
export function ancestorsOf(row: Pick<PlaceLineRow, "id" | "parentId">, byId: Map<number, PlaceLineRow>): PlaceLineRow[] {
  const out: PlaceLineRow[] = [];
  const seen = new Set<number>([row.id]);
  let parentId = row.parentId;
  while (parentId !== null && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    if (isShown(parent) && currentName(parent) !== null) out.push(parent);
    parentId = parent.parentId;
  }
  return out;
}

type Named = { name: string; slug: string | null };

/** The town and the region of a place: the nearest city or village above it, and the nearest region. */
export function townAndRegion(row: PlaceLineRow, byId: Map<number, PlaceLineRow>): { town: Named | null; region: Named | null } {
  const above = ancestorsOf(row, byId);
  const named = (place: PlaceLineRow | undefined): Named | null => (place ? { name: currentName(place) ?? "", slug: place.slug } : null);
  return {
    town: named(above.find((place) => isTownKind(place.placeKind?.name ?? null))),
    region: named(above.find((place) => place.placeKind?.name === "region")),
  };
}
