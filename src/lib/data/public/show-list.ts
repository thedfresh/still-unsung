import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";
import { publicHref } from "@/lib/record-links";
import { compactSetlist } from "@/lib/shows/compact-setlist";
import { parsePeriod } from "@/lib/shows/period";
import { showStatusWords } from "@/lib/shows/review-words";
import { parseMonthDay } from "@/lib/shows/show-list";
import { SAT_IN_CHIP, type ShowListQuery } from "@/lib/validation/show-list";
import { countedIn } from "@/lib/data/counting";
import { countByBand, countByGroup, filterShows, showYears, type ShowListFilter } from "@/lib/data/shows/public-list";
import { findBands, findPeople, findPlaces, findWorks, publicBands, type NameMatchRow, type PublicBand } from "@/lib/data/shows/public-list-find";
import { isShown, publicName } from "@/lib/data/visibility";
import { labelOf } from "./place";
import { loadCardSets, loadCardShows, type CardSetRow, type CardShowRow } from "./show-card-queries";
import type { BandChip, PublicShowCard, PublicShowList, ShowListMatch } from "./show-list-types";
import { loadPublicSegments, loadSegmentStructure, type SegmentStructureRow } from "./show-queries";
import { buildLevel } from "./show-segments";
import type { PublicSet } from "./show-types";

/** Shows per page. Each card carries a setlist, so a page holds fewer rows than a plain list. */
export const SHOWS_PER_PAGE = 100;

const match = (kind: ShowListMatch["kind"], type: string) => (row: NameMatchRow): ShowListMatch => ({
  kind,
  name: row.name,
  href: publicHref(type, row.slug),
});

interface Resolved {
  filter: ShowListFilter;
  matches: ShowListMatch[];
  unmatched: PublicShowList["unmatched"];
}

/** Turn the query into IDs and parts: the text filters find their records first. */
async function resolve(query: ShowListQuery, db: PrismaClient, bands: PublicBand[]): Promise<Resolved> {
  const period = query.date ? parsePeriod(query.date) : null;
  const on = query.on ? parseMonthDay(query.on) : null;
  const text = { song: foldName(query.song), place: foldName(query.place), who: foldName(query.who) };
  const [works, places, people] = await Promise.all([
    text.song ? findWorks(db, text.song) : null,
    text.place ? findPlaces(db, text.place) : null,
    text.who ? findPeople(db, text.who) : null,
  ]);
  const matchedBands = text.who ? findBands(bands, text.who) : null;
  const unmatched: PublicShowList["unmatched"] = [];
  if (works?.length === 0) unmatched.push("song");
  if (places?.length === 0) unmatched.push("place");
  if (matchedBands?.length === 0 && people?.length === 0) unmatched.push("who");
  const chosen = new Set(query.band);
  const chosenIds = bands.filter((band) => band.slug !== null && chosen.has(band.slug)).map((band) => band.id);
  const satIn = chosen.has(SAT_IN_CHIP);
  return {
    filter: {
      all: query.all,
      // A date the list cannot read matches no show, rather than every show.
      date: period ? { from: period.from, to: period.to } : query.date ? "never" : null,
      onDay: on,
      placeIds: places ? places.map((row) => row.id) : null,
      workIds: works ? works.map((row) => row.id) : null,
      who: matchedBands && people ? { bandIds: matchedBands.map((row) => row.id), personIds: people.map((row) => row.id) } : null,
      bands: chosenIds.length > 0 || satIn ? { ids: chosenIds, groups: satIn ? ["guest-appearances"] : [] } : null,
    },
    matches: [
      ...(works ?? []).map(match("song", "Work")),
      ...(places ?? []).map(match("place", "Place")),
      ...(matchedBands ?? []).map(match("band", "Band")),
      ...(people ?? []).map(match("person", "Person")),
    ],
    unmatched,
  };
}

function statusWordsOf(row: CardShowRow): string | null {
  if (row.status === "TOOK_PLACE" && row.statusCertainty === "CONFIRMED") return null;
  const words = showStatusWords(row.status);
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}${row.statusCertainty === "CONFIRMED" ? "" : ` (${row.statusCertainty.toLowerCase()})`}`;
}

/** The public sets of each show, with their segments built by the show page's rules. */
async function setsByShow(db: PrismaClient, showIds: number[]): Promise<Map<number, PublicSet[]>> {
  const [sets, counted] = await Promise.all([loadCardSets(db, showIds), countedIn(db, showIds)]);
  const structure = await loadSegmentStructure(db, sets.map((set) => set.id));
  const details = await loadPublicSegments(db, sets.map((set) => set.id));
  const detailById = new Map(details.map((row) => [row.id, row]));
  const out = new Map<number, PublicSet[]>();
  const built = (set: CardSetRow): PublicSet => {
    const childrenOf = new Map<number | null, SegmentStructureRow[]>();
    for (const row of structure.filter((one) => one.setId === set.id)) childrenOf.set(row.parentId, [...(childrenOf.get(row.parentId) ?? []), row]);
    return {
      id: set.id,
      label: set.setType.displayName || set.setType.name,
      band: publicName(set.band),
      lineup: [],
      notes: [],
      segments: buildLevel(null, { childrenOf, details: detailById, notes: new Map(), lineup: new Map(), counted }),
    };
  };
  for (const set of sets) out.set(set.showId, [...(out.get(set.showId) ?? []), built(set)]);
  return out;
}

/**
 * The show cards of these shows, in the order given. A fixed number of queries (four), whatever
 * the number of shows. A show that is not public drops out.
 */
export async function getShowCards(ids: number[], db: PrismaClient = getPrisma()): Promise<PublicShowCard[]> {
  if (ids.length === 0) return [];
  const [rows, sets] = await Promise.all([loadCardShows(db, ids), setsByShow(db, ids)]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id): PublicShowCard[] => {
    const row = byId.get(id);
    if (!row) return [];
    const label = labelOf(row);
    const band = isShown(row.band) ? { name: row.band.name, slug: row.band.slug } : null;
    const showSets = (sets.get(id) ?? []).map((set) => ({ ...set, band: set.band && set.band !== band?.name ? set.band : null }));
    return [
      {
        id: row.id,
        slug: row.slug,
        date: label.date,
        timeLabel: row.timeLabel,
        placeName: label.placeName,
        placeSlug: isShown(row.place) ? row.place.slug : null,
        placeCertainty: row.placeCertainty,
        billedAs: row.billedAs,
        band,
        statusWords: statusWordsOf(row),
        setlist: compactSetlist(showSets),
      },
    ];
  });
}

/** Every year with a counted public show: each has a year page (D1), for the sitemap. */
export function listPublicShowYears(db: PrismaClient = getPrisma()): Promise<number[]> {
  return showYears(db);
}

/**
 * The show list (A2.1 to A2.6): the shows that pass every filter, in date order, one page of
 * cards, and the band chips with their counts. The filter runs in memory on the show index
 * (`src/lib/data/shows/public-list.ts`); a fixed number of queries, whatever the number of shows.
 */
export async function listPublicShows(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<PublicShowList> {
  const bands = await publicBands(db);
  const { filter, matches, unmatched } = await resolve(query, db, bands);
  const { shows, beforeBands, bandsOfShow, bands: bandById } = await filterShows(db, filter, bands);
  const chosen = new Set(query.band);
  const countOf = countByBand(beforeBands, bandsOfShow);
  const satInCount = countByGroup(beforeBands, bandsOfShow, bandById).get("guest-appearances") ?? 0;
  const chipList: BandChip[] = [
    ...bands.flatMap((band) =>
      band.isHunterBand && band.slug ? [{ value: band.slug, label: band.name, count: countOf.get(band.id) ?? 0, chosen: chosen.has(band.slug) }] : [],
    ),
    { value: SAT_IN_CHIP, label: "Bands he sat in with", count: satInCount, chosen: chosen.has(SAT_IN_CHIP) },
  ];
  const pages = Math.max(1, Math.ceil(shows.length / SHOWS_PER_PAGE));
  const page = Math.min(Math.max(1, query.page), pages);
  const ids = shows.slice((page - 1) * SHOWS_PER_PAGE, page * SHOWS_PER_PAGE).map((row) => row.id);
  return {
    total: shows.length,
    page,
    pages,
    cards: await getShowCards(ids, db),
    chips: chipList,
    allBands: beforeBands.length,
    matches,
    unmatched,
  };
}
