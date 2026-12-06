import { cutPage } from "@/lib/lists/pages";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";
import { publicHref } from "@/lib/record-links";
import { parsePeriod } from "@/lib/shows/period";
import { showStatusWords, timeText } from "@/lib/data/wording";
import { parseMonthDay } from "@/lib/shows/show-list";
import { BAND_GROUPS, BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { countedIn } from "@/lib/data/counting";
import { countByGroup, countByYear, filterShows, showYears, type ShowListFilter } from "@/lib/data/shows/public-list";
import { findPlaces, findWho, findWorks, type NameMatchRow } from "@/lib/data/shows/public-list-find";
import { isShown, publicName } from "@/lib/data/visibility";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { setLabelOf } from "@/lib/data/labels";
import { loadCardSets, loadCardShows, type CardSetRow, type CardShowRow } from "./show-card-queries";
import type { PublicShowCard, PublicShowIndex, PublicShowList, ShowListMatch, BandChip } from "./show-list-types";
import { loadPublicSegments, loadSegmentStructure } from "./show-queries";
import { compactSetlist, flatRows, structureBySet } from "@/lib/data/setlist";
import { countSongs } from "@/lib/data/setlist/numbers";
import { showBillFrom } from "@/lib/data/bills";
import { noteLead } from "@/lib/data/text";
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
async function resolve(query: ShowListQuery, db: PrismaClient): Promise<Resolved> {
  const period = query.date ? parsePeriod(query.date) : null;
  const on = query.on ? parseMonthDay(query.on) : null;
  const text = { song: foldName(query.song), place: foldName(query.place), who: foldName(query.who) };
  const [works, places, who] = await Promise.all([
    text.song ? findWorks(db, text.song) : null,
    text.place ? findPlaces(db, text.place) : null,
    text.who ? findWho(db, text.who) : null,
  ]);
  const people = who?.people ?? null;
  const matchedBands = who?.bands ?? null;
  const unmatched: PublicShowList["unmatched"] = [];
  if (works?.length === 0) unmatched.push("song");
  if (places?.length === 0) unmatched.push("place");
  if (matchedBands?.length === 0 && people?.length === 0) unmatched.push("who");
  return {
    filter: {
      all: query.all,
      // A date the list cannot read matches no show, rather than every show.
      date: period ? { from: period.from, to: period.to } : query.date ? "never" : null,
      onDay: on,
      placeIds: places ? places.map((row) => row.id) : null,
      workIds: works ? works.map((row) => row.id) : null,
      who: matchedBands && people ? { bandIds: matchedBands.map((row) => row.id), personIds: people.map((row) => row.id) } : null,
      bands: query.band.length > 0 ? query.band : null,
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
  const structureOf = structureBySet(structure);
  const out = new Map<number, PublicSet[]>();
  const built = (set: CardSetRow): PublicSet => {
    return {
      id: set.id,
      label: setLabelOf(set.setType),
      band: publicName(set.band),
      lineup: [],
      notes: [],
      incompleteReason: set.incompleteReason?.name ?? null,
      segments: flatRows(structureOf.get(set.id) ?? [], { details: detailById, notes: new Map(), lineup: new Map(), singers: new Map(), counted }),
    };
  };
  for (const set of sets) out.set(set.showId, [...(out.get(set.showId) ?? []), built(set)]);
  return out;
}

/** Each reason once, in set order. */
function incompleteReasonsOf(sets: readonly PublicSet[]): string[] {
  return [...new Set(sets.flatMap((set) => (set.incompleteReason ? [set.incompleteReason] : [])))];
}

/**
 * The show cards of these shows, in the order given. A fixed number of queries, whatever the
 * number of shows: one for the shows with their bill and first note, one for the sets, two for
 * the segments, plus the counting marks and the place tree. A show that is not public drops out.
 */
export async function getShowCards(ids: number[], db: PrismaClient = getPrisma()): Promise<PublicShowCard[]> {
  if (ids.length === 0) return [];
  const [rows, sets] = await Promise.all([loadCardShows(db, ids), setsByShow(db, ids)]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const labels = await showLabelsFor(db, rows);
  return ids.flatMap((id): PublicShowCard[] => {
    const row = byId.get(id);
    const label = labels.get(id);
    if (!row || !label) return [];
    const band = isShown(row.band) ? { name: row.band.name, slug: row.band.slug, isHunterBand: row.band.isHunterBand } : null;
    const showSets = (sets.get(id) ?? []).map((set) => ({ ...set, band: set.band && set.band !== band?.name ? set.band : null }));
    const note = row.entity.notes[0]?.note.body;
    return [
      {
        id: row.id,
        slug: row.slug,
        date: label.date,
        timeText: timeText(row),
        placeName: label.placeName,
        placeLine: label.placeLine,
        placeSlug: isShown(row.place) ? row.place.slug : null,
        placeCertainty: row.placeCertainty,
        billedAs: row.billedAs,
        band,
        statusWords: statusWordsOf(row),
        setlist: compactSetlist(showSets),
        count: countSongs(showSets),
        noteLead: note ? noteLead(note) : null,
        incompleteReasons: incompleteReasonsOf(showSets),
        bill: showBillFrom(row.bill, row.bandId),
      },
    ];
  });
}

/** Every year with a counted public show: each has a year page (D1), for the sitemap. */
export function listPublicShowYears(db: PrismaClient = getPrisma()): Promise<number[]> {
  return showYears(db);
}

/** The six band-group chips with the shows each lists, in the groups' order. */
function bandChips(counts: Map<BandGroup, number>, chosen: readonly BandGroup[]): BandChip[] {
  return BAND_GROUPS.map((group) => ({ value: group, label: BAND_GROUP_LABELS[group], count: counts.get(group) ?? 0, chosen: chosen.includes(group) }));
}

/**
 * The shows index (P2): each year with its number of counted shows, and the six band-group chips
 * with their counts. With a group chosen, the years and counts are for that group. A count is
 * what the year's page lists under the same choice. One pass over the show index.
 */
export async function listPublicShowIndex(query: Pick<ShowListQuery, "band">, db: PrismaClient = getPrisma()): Promise<PublicShowIndex> {
  const filter = { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: query.band.length > 0 ? query.band : null };
  const { shows, beforeBands, bandsOfShow, bands } = await filterShows(db, filter);
  const years = countByYear(shows);
  return {
    years,
    total: shows.length,
    datedTotal: years.reduce((sum, one) => sum + one.count, 0),
    chips: bandChips(countByGroup(beforeBands, bandsOfShow, bands), query.band),
    allBands: beforeBands.length,
  };
}

/**
 * The show list (A2.1 to A2.6): the shows that pass every filter, in date order, one page of
 * cards, and the band chips with their counts. The filter runs in memory on the show index
 * (`src/lib/data/shows/public-list.ts`); a fixed number of queries, whatever the number of shows.
 */
export async function listPublicShows(query: ShowListQuery, db: PrismaClient = getPrisma()): Promise<PublicShowList> {
  const { filter, matches, unmatched } = await resolve(query, db);
  const { shows, beforeBands, years, bandsOfShow, bands } = await filterShows(db, filter);
  const chipList = bandChips(countByGroup(beforeBands, bandsOfShow, bands), query.band);
  const { rows: shown, page, pages } = cutPage(shows, query.page, SHOWS_PER_PAGE);
  const ids = shown.map((row) => row.id);
  return {
    total: shows.length,
    page,
    pages,
    cards: await getShowCards(ids, db),
    years,
    chips: chipList,
    allBands: beforeBands.length,
    matches,
    unmatched,
  };
}
