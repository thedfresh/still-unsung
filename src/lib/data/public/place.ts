import { cache } from "react";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { isTownKind, isVenueKind } from "@/lib/data/wording";
import { compareNames } from "@/lib/order/names";
import { listedShowsAtPlaces, type PlaceShowRow } from "@/lib/data/counting";
import { insideOf, nameUse, placeCounts, publicChain, tree } from "@/lib/data/places";
import { currentName, lineOf, treeLineOf } from "./place-lines";
import {
  loadChildPlaces,
  loadPlaceShowLabels,
  loadPublicPlaceAddresses,
  loadPublicPlaceRow,
  publicPlaceExists as placeExists,
  type PublicPlaceRowData,
} from "./place-queries";
import type { PublicPlaceName, PublicPlacePage } from "./place-types";
import { endShowIds, getShowLines } from "./cards";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import { buildLinks } from "./work";
import { loadWorkLinks } from "./work-queries";
import type { PublicShowLabel } from "./work-types";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { placeLine } from "@/lib/data/labels/place-line";
import { showsWithRecording } from "@/lib/data/shows/public-list";


/**
 * When each name was in use, from the shows at the place itself (item 81): the count, the first and
 * the last show of each name. A show with no name of its own counts for the main name.
 */
function buildNames(
  place: PublicPlaceRowData,
  direct: PlaceShowRow[],
  labels: Map<number, PublicShowLabel>,
  notes: Map<number, { id: number; body: string }[]>,
): PublicPlaceName[] {
  const uses = new Map(placeNameUses(place, direct).map((use) => [use.nameId, use]));
  return place.names.map((name) => {
    const use = uses.get(name.id);
    return {
      id: name.id,
      name: name.name,
      main: use?.main ?? false,
      shows: use?.shows ?? 0,
      first: labels.get(use?.firstShowId ?? -1) ?? null,
      last: labels.get(use?.lastShowId ?? -1) ?? null,
      notes: notes.get(name.id) ?? [],
    };
  });
}

/** The use of each name from the counted shows at the place: the one rule of the place editor too (`nameUse`). */
const placeNameUses = (place: PublicPlaceRowData, direct: PlaceShowRow[]) => nameUse(place.names.map((n) => n.id), direct, place.mainNameId);

/**
 * Everything a place page needs, by slug. Null when no public place has the slug. Every
 * show, in date order, from the places inside as well (the roll-up of HSA-185), as show lines (no setlist). A
 * fixed number of queries, whatever the number of shows, names or places inside; the count is in
 * `tests/db/public-places.test.ts`.
 */
async function readPublicPlacePage(slug: string, db: PrismaClient): Promise<PublicPlacePage | null> {
  const place = await loadPublicPlaceRow(db, slug);
  if (!place || place.slug === null) return null;
  const nameIds = place.names.map((name) => name.id);
  const [places, children, countRows, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    tree(db),
    loadChildPlaces(db, place.id),
    placeCounts(db),
    loadPublicNotes(db, [place.id, ...nameIds]),
    loadWrittenAbout(db, place.id),
    loadMentions(db, place.id),
    loadWorkLinks(db, place.id),
  ]);
  // The page lists every listed show (item 189); its totals, first and last, and names count only the counted ones.
  const listed = await listedShowsAtPlaces(db, insideOf(places.children, place.id));
  const order: PlaceShowRow[] = listed.filter((row) => row.counted).map((row) => ({ showId: row.showId, placeId: row.placeId as number, placeNameId: row.placeNameId }));
  const counts = new Map([...countRows].map(([id, count]) => [id, count.total]));
  const direct = order.filter((row) => row.placeId === place.id);

  // The shows that need a label: the first and last, and the first and last of each name. The page's shows are lines.
  const wanted = new Set(endShowIds(order));
  for (const use of placeNameUses(place, direct)) {
    for (const showId of [use.firstShowId, use.lastShowId]) if (showId !== null) wanted.add(showId);
  }
  const [labelRows, lines, recorded] = await Promise.all([loadPlaceShowLabels(db, [...wanted]), getShowLines(listed, db), showsWithRecording(db, listed.map((row) => row.showId))]);
  const shows = lines.map((line) => ({ ...line, hasRecording: recorded.has(line.id) }));
  const labelByShow = await showLabelsFor(db, labelRows);

  const notes = new Map<number, { id: number; body: string }[]>();
  for (const row of noteRows) notes.set(row.entityId, [...(notes.get(row.entityId) ?? []), row.note]);

  const kind = place.placeKind?.name ?? null;
  const name = currentName(place) ?? "Unnamed place";
  const inside = children
    .flatMap((row) => lineOf(row, counts) ?? [])
    .filter((line) => line.shows > 0)
    .sort((a, b) => compareNames(a.name, b.name));
  // The places above, nearest first: the place line's order.
  const above = publicChain(places, place.id).map((row) => treeLineOf(row, counts));
  return {
    id: place.id,
    slug: place.slug,
    name,
    kind,
    isVenue: isVenueKind(kind),
    chain: [...above].reverse(),
    line: placeLine(name, place.slug, above).slice(1),
    names: buildNames(place, direct, labelByShow, notes),
    directShows: direct.length,
    totalShows: order.length,
    listedShows: listed.length,
    first: labelByShow.get(order[0]?.showId ?? -1) ?? null,
    last: labelByShow.get(order.at(-1)?.showId ?? -1) ?? null,
    venueCount: isTownKind(kind) ? inside.length : 0,
    children: inside,
    shows: { rows: shows },
    notes: notes.get(place.id) ?? [],
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    links: buildLinks(linkRows),
    pageText: place.entity.pageText,
    updatedAt: place.updatedAt,
  };
}

const placePageOnce = cache(readPublicPlacePage);

/** The place page, read once per request: `generateMetadata` and the page share the one read (HSA-301). */
export function getPublicPlacePage(slug: string, db: PrismaClient = getPrisma()): Promise<PublicPlacePage | null> {
  return placePageOnce(slug, db);
}

/** True when a public place has this slug, for the proxy's 404. */
export function publicPlaceExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return placeExists(slug, db);
}

/** The address and last change of every public place with a slug, for the sitemap. */
export async function listPublicPlaceAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await loadPublicPlaceAddresses(db);
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}
