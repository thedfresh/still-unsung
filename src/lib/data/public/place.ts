import { cache } from "react";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { isVenueKind } from "@/lib/data/wording";
import { showsByVenue } from "@/lib/places/venues";
import { byShows } from "@/lib/places/place-list";
import { listedShowsAtPlaces, type PlaceShowRow } from "@/lib/data/counting";
import { insideOf, nameToldApart, nameUse, placeCounts, publicChain, tree } from "@/lib/data/places";
import { currentName, treeLineOf } from "./place-lines";
import {
  loadPlaceShowLabels,
  loadPublicPlaceAddresses,
  loadPublicPlaceRow,
  publicPlaceExists as placeExists,
  type PublicPlaceRowData,
} from "./place-queries";
import type { PublicPlaceName, PublicPlacePage, PublicPlaceShows, ShowPlaceHere } from "./place-types";
import { endShowIds } from "./cards";
import { bandViewOf } from "@/lib/bands/band-views";
import type { SearchParams } from "@/lib/lists/query";
import { entrySize } from "@/lib/records/entry-size";
import { placeBar } from "@/lib/shows/record-bars";
import { readListedShows } from "./chosen-shows";
import { recordFilters } from "./record-shows";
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
 * Everything a place page needs but its shows' rows, by slug. Null when no public place has the
 * slug. `listed` holds every show, in date order, from the places inside as well (the roll-up of
 * HSA-185); `getPublicPlaceShows` reads what the page draws of them. A fixed number
 * of queries, whatever the number of shows, names or places inside; the count is in
 * `tests/db/public-places.test.ts`.
 */
async function readPublicPlacePage(slug: string, db: PrismaClient): Promise<PublicPlacePage | null> {
  const place = await loadPublicPlaceRow(db, slug);
  if (!place || place.slug === null) return null;
  const nameIds = place.names.map((name) => name.id);
  const [places, countRows, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    tree(db),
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

  // The shows that need a label: the first and last.
  const labelByShow = await showLabelsFor(db, await loadPlaceShowLabels(db, [...endShowIds(order)]));

  const notes = new Map<number, { id: number; body: string }[]>();
  for (const row of noteRows) notes.set(row.entityId, [...(notes.get(row.entityId) ?? []), row.note]);

  const names = buildNames(place, direct, notes);
  const others = otherNameByShow(names, direct);

  const kind = place.placeKind?.name ?? null;
  const name = currentName(place) ?? "Unnamed place";
  // The venues inside, each once with its listed shows; two of one name say the place each is in.
  const venues = [...showsByVenue(places, listed, place.id)].flatMap(([id, inVenue]) => {
    const label = nameToldApart(places, id);
    const node = places.byId.get(id);
    return node && label ? [{ id, slug: node.slug, name: label, kind: node.kind, shows: inVenue.length }] : [];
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
    venues: byShows(venues),
    listed: order.map(({ showId, placeId }) => ({ showId, placeId, otherName: others.get(showId) ?? null })),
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

/**
 * What a place page reads of its shows, for its size, tab and filters: the page and the speed
 * check both call this. Only a page with many shows has tabs (`entrySize`); its "Shows" tab reads
 * no setlist. A page with a few always lists their setlists.
 */
export async function getPublicPlaceShows(place: PublicPlacePage, params: SearchParams, db: PrismaClient = getPrisma()): Promise<PublicPlaceShows> {
  const tab = entrySize(place.totalShows) === "many" ? bandViewOf(params) : null;
  const [list, filters] = await Promise.all([readListedShows(place.listed.map((row) => row.showId), tab !== "dates", db), recordFilters(placeBar(place, tab ?? "dates"), params, db)]);
  const where = new Map(place.listed.map(({ showId, placeId, otherName }) => [showId, { placeId, otherName }]));
  const here = <Show extends { id: number }>(row: Show): Show & ShowPlaceHere => ({ ...row, ...(where.get(row.id) ?? { placeId: place.id, otherName: null }) });
  // Each kind is mapped on its own: the type of its rows goes with it.
  if (list.kind === "dates") return { tab, filters, list: { kind: "dates", shows: { ...list.shows, rows: list.shows.rows.map(here) } } };
  return { tab, filters, list: { kind: "setlists", shows: { ...list.shows, rows: list.shows.rows.map(here) } } };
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
