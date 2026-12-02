import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { isVenueKind } from "@/lib/places/place-words";
import { compareNames } from "@/lib/order/names";
import { ancestorsOf, currentName, lineOf } from "./place-lines";
import {
  loadChildPlaces,
  loadPlaceChainIds,
  loadPlaceCounts,
  loadPlaceLines,
  loadPlaceShowLabels,
  loadPlaceShowOrder,
  loadPublicPlaceAddresses,
  loadPublicPlaceRow,
  publicPlaceExists as placeExists,
  type PlaceShowLabelRow,
  type PlaceShowOrderRow,
  type PublicPlaceRowData,
} from "./place-queries";
import type { PublicPlaceName, PublicPlacePage, PublicPlaceShow } from "./place-types";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import { buildLinks } from "./work";
import { loadWorkLinks } from "./work-queries";
import type { PublicShowLabel } from "./work-types";
import { isShown, publicName } from "@/lib/data/visibility";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PLACE_SHOWS_PER_PAGE = 200;

/** The show as a label. A show with no name of its own uses the latest name of its place (item 81). */
export function labelOf(row: PlaceShowLabelRow): PublicShowLabel {
  const used = row.placeNameId !== null ? publicName(row.placeName) : isShown(row.place) ? (row.place.names[0]?.name ?? null) : null;
  return {
    id: row.id,
    slug: row.slug,
    date: {
      dateYear: row.dateYear,
      dateMonth: row.dateMonth,
      dateDay: row.dateDay,
      dateEndYear: row.dateEndYear,
      dateEndMonth: row.dateEndMonth,
      dateEndDay: row.dateEndDay,
      dateAsWritten: row.dateAsWritten,
      dateCertainty: row.dateCertainty,
    },
    placeName: used,
    placeCertainty: row.placeCertainty,
  };
}

/**
 * When each name was in use, from the shows at the place itself (item 81): the count, the first and
 * the last show of each name. A show with no name of its own counts for the latest name.
 */
function buildNames(
  place: PublicPlaceRowData,
  direct: PlaceShowOrderRow[],
  labels: Map<number, PublicShowLabel>,
  notes: Map<number, { id: number; body: string }[]>,
): PublicPlaceName[] {
  const latestId = place.names.at(-1)?.id ?? null;
  return place.names.map((name) => {
    const shows = direct.filter((row) => (row.placeNameId ?? latestId) === name.id);
    return {
      id: name.id,
      name: name.name,
      latest: name.id === latestId,
      shows: shows.length,
      first: labels.get(shows[0]?.showId ?? -1) ?? null,
      last: labels.get(shows.at(-1)?.showId ?? -1) ?? null,
      notes: notes.get(name.id) ?? [],
    };
  });
}

/**
 * Everything a place page needs, by slug. Null when no public place has the slug. One page of
 * shows, in date order, from the places inside as well (the roll-up of HSA-185). A fixed number of
 * queries (eleven at most), whatever the number of shows, names or places inside.
 */
export async function getPublicPlacePage(slug: string, page = 1, db: PrismaClient = getPrisma()): Promise<PublicPlacePage | null> {
  const place = await loadPublicPlaceRow(db, slug);
  if (!place || place.slug === null) return null;
  const nameIds = place.names.map((name) => name.id);
  const [chainIds, children, countRows, order, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    loadPlaceChainIds(db, place.id),
    loadChildPlaces(db, place.id),
    loadPlaceCounts(db),
    loadPlaceShowOrder(db, place.id),
    loadPublicNotes(db, [place.id, ...nameIds]),
    loadWrittenAbout(db, place.id),
    loadMentions(db, place.id),
    loadWorkLinks(db, place.id),
  ]);
  const above = await loadPlaceLines(db, chainIds.map((row) => row.id));
  const counts = new Map(countRows.map((row) => [row.placeId, row.total]));
  const direct = order.filter((row) => row.placeId === place.id);

  const pages = Math.max(1, Math.ceil(order.length / PLACE_SHOWS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  const shown = order.slice((current - 1) * PLACE_SHOWS_PER_PAGE, current * PLACE_SHOWS_PER_PAGE);
  // The shows that need a label: this page, the first and last, and the first and last of each name.
  const latestId = place.names.at(-1)?.id ?? null;
  const wanted = new Set<number>(shown.map((row) => row.showId));
  for (const row of [order[0], order.at(-1)]) if (row) wanted.add(row.showId);
  for (const name of place.names) {
    const used = direct.filter((row) => (row.placeNameId ?? latestId) === name.id);
    for (const row of [used[0], used.at(-1)]) if (row) wanted.add(row.showId);
  }
  const labelRows = await loadPlaceShowLabels(db, [...wanted]);
  const labelByShow = new Map(labelRows.map((row) => [row.id, labelOf(row)]));
  const rowByShow = new Map(labelRows.map((row) => [row.id, row]));

  const notes = new Map<number, { id: number; body: string }[]>();
  for (const row of noteRows) notes.set(row.entityId, [...(notes.get(row.entityId) ?? []), row.note]);

  const byId = new Map(above.map((row) => [row.id, row]));
  const rows: PublicPlaceShow[] = shown.flatMap((item) => {
    const show = labelByShow.get(item.showId);
    const data = rowByShow.get(item.showId);
    if (!show || !data) return [];
    const there = item.placeId === place.id ? null : data.place;
    const inside = isShown(there) && there.names[0] ? { name: there.names[0].name, slug: there.slug } : null;
    return [{ show, inside }];
  });
  const kind = place.placeKind?.name ?? null;
  return {
    id: place.id,
    slug: place.slug,
    name: currentName(place) ?? "Unnamed place",
    kind,
    isVenue: isVenueKind(kind),
    chain: ancestorsOf(place, byId).reverse().flatMap((row) => lineOf(row, counts) ?? []),
    names: buildNames(place, direct, labelByShow, notes),
    directShows: direct.length,
    totalShows: order.length,
    first: labelByShow.get(order[0]?.showId ?? -1) ?? null,
    last: labelByShow.get(order.at(-1)?.showId ?? -1) ?? null,
    children: children.flatMap((row) => lineOf(row, counts) ?? []).sort((a, b) => compareNames(a.name, b.name)),
    shows: { rows, page: current, pages },
    notes: notes.get(place.id) ?? [],
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    links: buildLinks(linkRows),
    updatedAt: place.updatedAt,
  };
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
