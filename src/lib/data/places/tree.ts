import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { countedShowsAtPlaces, showsAttachedToPlaces, type ShowRule } from "@/lib/data/counting";
import { ENTITY_FLAG, isShown } from "@/lib/data/visibility";
import { mainPlaceName } from "@/lib/data/labels/main-place-name";
import { isTownKind } from "@/lib/data/wording";
import { chainOf, insideOf, rollUp, spansOf, treeOf, type PlaceCount, type PlaceSpan, type PlaceTree } from "@/lib/places/tree";

/**
 * The place module: the one read of the place tree, and the answers built on
 * it. The walks are the pure functions of `src/lib/places/tree.ts`. No recursive SQL anywhere.
 */

/** One place of the tree. */
export interface TreePlace {
  id: number;
  parentId: number | null;
  /** The name of the place's kind: "city", "region", "hall" … */
  kind: string | null;
  slug: string | null;
  /** True when the place is public (the visibility rule). */
  shown: boolean;
  /** The main public name (`mainPlaceName` of the public names). Null when the place is private or no name is public. */
  name: string | null;
  /** The main name, public or not: the label the admin reads. Null when the place has no name. */
  mainName: string | null;
  /** Every public name, oldest first; empty for a private place. */
  publicNames: string[];
}

/** Every place in one query: a few hundred rows. */
async function readTree(db: PrismaClient): Promise<PlaceTree<TreePlace>> {
  const rows = await db.place.findMany({
    relationLoadStrategy: "join",
    select: {
      id: true,
      parentId: true,
      slug: true,
      placeKind: { select: { name: true } },
      ...ENTITY_FLAG,
      mainNameId: true,
      names: { orderBy: { position: "asc" }, select: { id: true, name: true, ...ENTITY_FLAG } },
    },
  });
  return treeOf(
    rows.map((row) => {
      const shown = isShown(row);
      const publicNames = shown ? row.names.filter((name) => isShown(name)) : [];
      return {
        id: row.id,
        parentId: row.parentId,
        kind: row.placeKind?.name ?? null,
        slug: row.slug,
        shown,
        name: mainPlaceName(publicNames, row.mainNameId)?.name ?? null,
        mainName: mainPlaceName(row.names, row.mainNameId)?.name ?? null,
        publicNames: publicNames.map((name) => name.name),
      };
    }),
  );
}

const treeOnce = cache(readTree);

/**
 * The whole place tree, read once per request (React `cache`). The save never reads it: a save
 * reads the parents through its own transaction (rule 19).
 */
export function tree(db: PrismaClient = getPrisma()): Promise<PlaceTree<TreePlace>> {
  return treeOnce(db);
}

/** True when a public reader may see the place: public, with a public name. */
export const isPublicPlace = (place: TreePlace | undefined): place is TreePlace & { name: string } => place !== undefined && place.shown && place.name !== null;

/** The public places above a place, nearest first. A private place is skipped; the walk goes on above it. */
export function publicChain(places: PlaceTree<TreePlace>, id: number): (TreePlace & { name: string })[] {
  return chainOf(places.parents, id).ids.flatMap((at) => {
    const place = places.byId.get(at);
    return isPublicPlace(place) ? [place] : [];
  });
}

/** The public places among these places and every place inside them, at any depth: the show list's place filter. */
export function publicPlacesInside(places: PlaceTree<TreePlace>, rootIds: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (const root of rootIds) for (const id of insideOf(places.children, root)) if (places.byId.get(id)?.shown) out.add(id);
  return out;
}

type Named = { id: number; name: string; slug: string | null };

/** The town and the region of a place: the nearest public city or village above it, and the nearest public region. */
export function townAndRegion(places: PlaceTree<TreePlace>, id: number): { town: Named | null; region: Named | null } {
  const above = publicChain(places, id);
  const named = (place: (TreePlace & { name: string }) | undefined): Named | null => (place ? { id: place.id, name: place.name, slug: place.slug } : null);
  return { town: named(above.find((place) => isTownKind(place.kind))), region: named(above.find((place) => place.kind === "region")) };
}

/**
 * Where a place is, nearest first: its town and its region (`townAndRegion`); with no region above
 * it, its country. What the search results say after a place's kind (`placeKindLine`).
 */
export function placeWithin(places: PlaceTree<TreePlace>, id: number): Named[] {
  const { town, region } = townAndRegion(places, id);
  const top = publicChain(places, id).at(-1);
  const country = !region && top && top.id !== town?.id ? { id: top.id, name: top.name, slug: top.slug } : null;
  return [town, region, country].filter((one): one is Named => one !== null && one.id !== id);
}

/**
 * The direct and total counts of every place (HSA-185): the shows the counting rule gives each
 * place, rolled up the tree. The admin asks for `every` show, the public pages for the `counted`
 * shows; the tree and the roll-up are the same. Two queries (one when the tree is already read).
 */
export async function placeCounts(db: PrismaClient = getPrisma(), rule: ShowRule = "counted"): Promise<Map<number, PlaceCount>> {
  const [places, attached] = await Promise.all([tree(db), showsAttachedToPlaces(db, rule)]);
  return rollUp(attached, places);
}

/**
 * The first and the last counted show of every public place, rolled up the tree like `placeCounts`
 * (HSA-489): a show at a venue is a show of its town, region and country too. Two queries and the
 * show index (one when the tree is already read).
 */
export async function placeSpans(db: PrismaClient = getPrisma()): Promise<Map<number, PlaceSpan>> {
  const [places, shows] = await Promise.all([tree(db), countedShowsAtPlaces(db)]);
  return spansOf(shows, places);
}

/**
 * A place's public name for a list of filters (HSA-674): its main name, and the place it is in when
 * another public place has the same name ("Portland, OR"; "Capitol Theatre, Concord"). Null when the
 * place has no public name. The place list tells the names of one pill apart in the same way.
 */
export function nameToldApart(places: PlaceTree<TreePlace>, id: number): string | null {
  const place = places.byId.get(id);
  if (!isPublicPlace(place)) return null;
  const shared = [...places.byId.values()].some((other) => other.id !== id && isPublicPlace(other) && other.name === place.name);
  if (!shared) return place.name;
  const above = publicChain(places, id).find((one) => one.id !== id && one.name !== place.name);
  return above ? `${place.name}, ${above.name}` : place.name;
}
