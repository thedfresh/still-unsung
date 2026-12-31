import { cache } from "react";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { isVenueKind } from "@/lib/data/wording";
import { byShows } from "@/lib/places/place-list";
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
import { endShowIds } from "./cards";
import { getTimelineCards } from "@/lib/data/cards";
import { flagsOfShowIds } from "./chosen-shows";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import { buildLinks } from "./work";
import { loadWorkLinks } from "./work-queries";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { placeLine } from "@/lib/data/labels/place-line";

/** A show at the place or inside it, with its year. */
type DatedPlaceShow = PlaceShowRow & { dateYear: number | null };

/**
 * When each name was in use, from the shows at the place itself (item 81): the count, the first and
 * the last year of each name. A show with no name of its own counts for the main name.
 */
function buildNames(
  place: PublicPlaceRowData,
  direct: DatedPlaceShow[],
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
      firstYear: use?.firstYear ?? null,
      lastYear: use?.lastYear ?? null,
      notes: notes.get(name.id) ?? [],
    };
  });
}

/**
 * The other name each show at the place itself used (HSA-665): a show with a name of its own that
 * is not the main name. A show with no name of its own takes the main name (`nameUse`), so it has none.
 */
function otherNameByShow(names: PublicPlaceName[], direct: PlaceShowRow[]): Map<number, string> {
  const byId = new Map(names.filter((name) => !name.main).map((name) => [name.id, name.name]));
  return new Map(direct.flatMap((row) => {
    const other = row.placeNameId === null ? undefined : byId.get(row.placeNameId);
    return other === undefined ? [] : [[row.showId, other] as const];
  }));
}

/** The use of each name from the counted shows at the place: the one rule of the place editor too (`nameUse`). */
const placeNameUses = (place: PublicPlaceRowData, direct: DatedPlaceShow[]) => nameUse(place.names.map((n) => n.id), direct, place.mainNameId);

/**
 * Everything a place page needs, by slug. Null when no public place has the slug. Every
 * show, in date order, from the places inside as well (the roll-up of HSA-185), as timeline cards with their setlists and filter flags. A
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
  // The page lists every listed show (item 189); its totals, first and last, and names count every one (item 224).
  const listed = await listedShowsAtPlaces(db, insideOf(places.children, place.id));
  const order: DatedPlaceShow[] = listed.map((row) => ({ showId: row.showId, placeId: row.placeId as number, placeNameId: row.placeNameId, dateYear: row.dateYear }));
  const counts = new Map([...countRows].map(([id, count]) => [id, count.total]));
  const direct = order.filter((row) => row.placeId === place.id);

  // The years of the page skip a show with no year, which the show order puts first.
  const years = order.flatMap((row) => row.dateYear ?? []);

  // The shows that need a label: the first and last. The page's shows are timeline cards, with the flags the pill row filters by (HSA-676).
  const showIds = listed.map((row) => row.showId);
  const [labelRows, cards, facts] = await Promise.all([loadPlaceShowLabels(db, [...endShowIds(order)]), getTimelineCards(showIds, db), flagsOfShowIds(showIds, db)]);
  const labelByShow = await showLabelsFor(db, labelRows);

  const notes = new Map<number, { id: number; body: string }[]>();
  for (const row of noteRows) notes.set(row.entityId, [...(notes.get(row.entityId) ?? []), row.note]);

  const names = buildNames(place, direct, notes);
  const others = otherNameByShow(names, direct);
  const placeOfShow = new Map(order.map((row) => [row.showId, row.placeId]));
  const shows = cards.map((card) => ({ ...card, placeId: placeOfShow.get(card.id) ?? place.id, otherName: others.get(card.id) ?? null }));

  const kind = place.placeKind?.name ?? null;
  const name = currentName(place) ?? "Unnamed place";
  const inside = byShows(children.flatMap((row) => lineOf(row, counts) ?? []).filter((line) => line.shows > 0));
  // Every public place inside where a show was, by its main public name, for the Venue button (HSA-676).
  const venues = [...new Set(order.map((row) => row.placeId))].flatMap((id) => {
    const node = id === place.id ? undefined : places.byId.get(id);
    return node?.shown && node.name ? [treeLineOf({ ...node, name: node.name }, counts)] : [];
  });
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
    names,
    directShows: direct.length,
    totalShows: order.length,
    first: labelByShow.get(order[0]?.showId ?? -1) ?? null,
    last: labelByShow.get(order.at(-1)?.showId ?? -1) ?? null,
    firstYear: years[0] ?? null,
    lastYear: years.at(-1) ?? null,
    children: inside,
    venues: byShows(venues),
    shows: { rows: shows, ...facts },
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
