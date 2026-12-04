import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { countShowsInPlace } from "@/lib/data/places";
import { choices, byPosition, readPanel } from "@/lib/data/records/panel";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import type { PlaceEditData, PlaceNameRow } from "@/lib/places/edit-types";
import { sortByName } from "@/lib/order/names";
import { storedRow } from "@/lib/records/panel-rows";
import { showsListHref } from "@/lib/record-links";

/**
 * Everything the place editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The shared panel is read by `readPanel`. The chain above the place is
 * read from the whole place tree (small: one query for the parents, one for the latest names).
 */

function readPlace(db: PrismaClient, id: number) {
  return db.place.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
      names: { orderBy: { position: "asc" } },
      children: { select: { id: true, placeKind: { select: { name: true } } } },
    },
  });
}

/** The ancestors of a place, nearest first, from the whole tree. A loop in the data stops at a place already seen. */
function ancestorIds(parents: Map<number, number | null>, id: number): number[] {
  const chain: number[] = [];
  for (let at = parents.get(id) ?? null; at !== null && !chain.includes(at) && at !== id; at = parents.get(at) ?? null) chain.push(at);
  return chain;
}

/** The latest name of each of these places (the highest position), by place ID. */
async function latestNames(db: PrismaClient, ids: number[]): Promise<Map<number, string>> {
  const rows = await db.placeName.findMany({ where: { placeId: { in: ids } }, orderBy: [{ placeId: "asc" }, { position: "asc" }], select: { placeId: true, name: true } });
  return new Map(rows.map((row) => [row.placeId, row.name]));
}

const kindWords = (name: string | undefined) => (name ? ` (${name})` : "");

/** The stored place for the editor, or null when there is none. */
export async function getPlaceEditData(id: number, db: PrismaClient = getPrisma()): Promise<PlaceEditData | null> {
  const place = await readPlace(db, id);
  if (!place) return null;
  const [panel, kinds, tree, used, counts] = await Promise.all([
    readPanel(db, id, "place"),
    db.placeKind.findMany(byPosition),
    db.place.findMany({ select: { id: true, parentId: true } }),
    db.show.groupBy({ by: ["placeNameId"], where: { placeId: id, placeNameId: { not: null } }, _count: { _all: true } }),
    countShowsInPlace(id, db),
  ]);
  const parents = new Map(tree.map((row) => [row.id, row.parentId]));
  const chainIds = ancestorIds(parents, id);
  const labels = await latestNames(db, [...chainIds, ...place.children.map((child) => child.id)]);
  const names: PlaceNameRow[] = place.names.map((row) => ({ ...storedRow("name", row), name: row.name, position: row.position }));
  const latest = names.at(-1)?.name ?? `Place ${id}`;
  return {
    ...panel.data,
    id: place.id,
    rev: place.rev,
    name: latest,
    draft: {
      ...panel.draft,
      fields: { placeKindId: place.placeKindId === null ? "" : String(place.placeKindId), ...panelFieldsOf(place.entity) },
      parentId: place.parentId,
      parentLabel: place.parentId === null ? "" : (labels.get(place.parentId) ?? `Place ${place.parentId}`),
      names,
    },
    kindChoices: choices(kinds),
    chain: chainIds.map((chainId) => labels.get(chainId) ?? `Place ${chainId}`),
    inside: sortByName(
      place.children.map((child) => `${labels.get(child.id) ?? `Place ${child.id}`}${kindWords(child.placeKind?.name)}`),
      (line) => line,
    ),
    namesUsed: used.flatMap((row) => (row.placeNameId === null ? [] : [{ nameId: row.placeNameId, shows: row._count._all }])),
    showCount: counts.inside,
    showsHref: showsListHref({ place: id }),
  };
}
