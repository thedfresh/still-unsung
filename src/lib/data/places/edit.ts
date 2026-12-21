import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { choices, byPosition, readPanel } from "@/lib/data/records/panel";
import { chainOf } from "@/lib/places/tree";
import { placeCounts, tree } from "./tree";
import { placeNameUse } from "./name-use";
import { placeCard } from "./list-card";
import { mainPlaceName } from "@/lib/data/labels/main-place-name";
import { placeNameLinks } from "@/lib/data/compound/place-name-uses";
import { ENTITY_FLAG, isShown, PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import type { PlaceTree } from "@/lib/places/tree";
import type { TreePlace } from "./tree";
import type { PlaceEditData, PlaceNameRow } from "@/lib/places/edit-types";
import { sortByName } from "@/lib/order/names";
import { citationRows, noteRows, storedRow } from "@/lib/records/panel-rows";
import { publicHref, showsListHref } from "@/lib/record-links";

/**
 * Everything the place editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The shared panel is read by `readPanel`. The chain above the place and
 * the labels of the places around it come from the place tree (`tree`, one query per request).
 */

function readPlace(db: PrismaClient, id: number) {
  return db.place.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
      names: { orderBy: { position: "asc" }, include: ENTITY_FLAG },
      children: { select: { id: true, placeKind: { select: { name: true } } } },
    },
  });
}

const kindWords = (name: string | undefined) => (name ? ` (${name})` : "");

/** The stored place for the editor, or null when there is none. */
export async function getPlaceEditData(id: number, db: PrismaClient = getPrisma()): Promise<PlaceEditData | null> {
  const place = await readPlace(db, id);
  if (!place) return null;
  const nameIds = place.names.map((row) => row.id);
  // The place tree, read once: the labels below and the list card share it (HSA-541).
  const placesRead: Promise<PlaceTree<TreePlace>> = tree(db);
  const [panel, kinds, places, used, links, counts, nameNotes, nameCitations, card] = await Promise.all([
    readPanel(db, id, "place"),
    db.placeKind.findMany(byPosition),
    placesRead,
    // Derived, never typed: how many shows carry each name, and from which year to which. The public page reads the same rule.
    placeNameUse(db, id),
    // What a delete of a name would also take: its outside IDs and the mentions of it.
    placeNameLinks(db, nameIds),
    placeCounts(db, "every"),
    // A name is its own record: its notes and citations hang from its own entity.
    db.noteAttachment.findMany({ where: { entityId: { in: nameIds } }, orderBy: { id: "asc" }, include: { note: { include: { _count: { select: { attachments: true } } } } } }),
    db.citation.findMany({ where: { entityId: { in: nameIds } }, orderBy: { id: "asc" }, include: { source: { select: { title: true, key: true } }, viaSource: { select: { title: true, key: true } }, contributor: { select: { name: true } } } }),
    placeCard(db, id, placesRead),
  ]);
  /** A place's main name, public or not. */
  const labelOf = (placeId: number) => places.byId.get(placeId)?.mainName ?? `Place ${placeId}`;
  const names: PlaceNameRow[] = place.names.map((row) => ({
    ...storedRow("name", row),
    name: row.name,
    position: row.position,
    notes: noteRows(nameNotes.filter((a) => a.entityId === row.id)),
    citations: citationRows(nameCitations.filter((c) => c.entityId === row.id)),
  }));
  const main = mainPlaceName(names, place.mainNameId)?.name ?? `Place ${id}`;
  return {
    ...panel.data,
    id: place.id,
    rev: place.rev,
    name: main,
    publicHref: panelFieldsOf(place.entity).publicMark ? publicHref("Place", place.slug) : null,
    draft: {
      ...panel.draft,
      fields: { slug: place.slug ?? "", placeKindId: place.placeKindId === null ? "" : String(place.placeKindId), ...panelFieldsOf(place.entity) },
      parentId: place.parentId,
      parentLabel: place.parentId === null ? "" : labelOf(place.parentId),
      names,
      mainNameId: place.mainNameId,
    },
    kindChoices: choices(kinds),
    chain: chainOf(places.parents, id).ids.map(labelOf),
    inside: sortByName(
      place.children.map((child) => `${labelOf(child.id)}${kindWords(child.placeKind?.name)}`),
      (line) => line,
    ),
    privateNameIds: place.names.filter((row) => !isShown(row)).map((row) => row.id),
    namesUsed: used.map((use) => ({
      nameId: use.nameId,
      shows: use.shows,
      unnamed: use.unnamed,
      firstYear: use.firstYear,
      lastYear: use.lastYear,
      outsideIds: links.get(use.nameId)?.outsideIds ?? 0,
      mentionedOn: links.get(use.nameId)?.mentionedOn ?? [],
    })),
    showCount: counts.get(id)?.total ?? 0,
    showsHref: showsListHref({ place: id }),
    directCount: counts.get(id)?.direct ?? 0,
    directHref: showsListHref({ place: id, direct: true }),
    card: card ?? { kind: "Place", line: "No shows here yet", groups: [] },
  };
}
