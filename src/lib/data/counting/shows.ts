import { cache } from "react";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { ShowFact } from "@/lib/people/appearances";
import { showIndex } from "@/lib/data/order";
import { allOf, hiddenWhere, visibleWhere } from "@/lib/data/visibility";
import { playedOrHeardMark, type HeardWord } from "./heard";
import type { ShowStatus } from "@/generated/prisma/enums";
import { countedShowWhere, HUNTER_ABSENT, listedPlayWhere, listedShowWhere, listedShowWithPlayWhere, playedOrHeardWhere, showThatWasNotWhere } from "./where";

/**
 * The counts of shows (HSA-292), on the one counted-show rule (`countedShowWhere`). A raw query
 * that needs the counted shows (a band's shows and sets) gets their IDs from that rule first and
 * never states the rule again. The place counts are per place here; the places module rolls them
 * up the tree in memory.
 */

/** Every counted show with its band and date: the base of a person's appearances and of the show list's filters. */
export async function countedShowFacts(db: PrismaClient, rule: ShowRule = "counted"): Promise<ShowFact[]> {
  const rows = await db.show.findMany({
    where: rule === "counted" ? listedShowWhere() : {},
    select: { id: true, bandId: true, dateYear: true, dateMonth: true, dateDay: true, band: { select: { isHunterBand: true } } },
  });
  return rows.map(({ band, ...show }) => ({ ...show, isHunterBand: band?.isHunterBand ?? false }));
}

/** The IDs of the counted shows, in no order. One query. */
export async function countedShowIds(db: PrismaClient): Promise<number[]> {
  return (await db.show.findMany({ where: countedShowWhere(), select: { id: true } })).map((row) => row.id);
}

const listedIdsOnce = cache(async (db: PrismaClient): Promise<readonly number[]> => (await db.show.findMany({ where: listedShowWhere(), select: { id: true } })).map((row) => row.id));

/** The IDs of the listed shows (item 189), in no order: the show lists' rows. One query, once per request (React `cache`): the public reads alone use it, never a save. */
export function listedShowIds(db: PrismaClient): Promise<readonly number[]> {
  return listedIdsOnce(db);
}

/** The IDs of the listed shows where any of these works is played (`listedShowWithPlayWhere`): the show list's song filter. One query. */
export async function listedShowsWithWorks(db: PrismaClient, workIds: number[]): Promise<number[]> {
  return (await db.show.findMany({ where: listedShowWithPlayWhere({ workId: { in: workIds } }), select: { id: true } })).map((row) => row.id);
}

/** The listed shows of each work played at one (`listedPlayWhere`): the show list's song filter, for every work at once. One query. */
export async function listedShowsOfEachWork(db: PrismaClient): Promise<Map<number, Set<number>>> {
  const rows = await db.segment.findMany({ where: listedPlayWhere(), select: { workId: true, set: { select: { showId: true } } } });
  const out = new Map<number, Set<number>>();
  for (const row of rows) if (row.workId !== null) out.set(row.workId, (out.get(row.workId) ?? new Set<number>()).add(row.set.showId));
  return out;
}

/** A listed show (item 189): a page lists every one and counts every one (item 224). */
export interface ListedShowRow {
  showId: number;
  placeId: number | null;
  placeNameId: number | null;
  dateYear: number | null;
  /** The show type's name, for the mark on a studio session or an interview ("Studio Session"). */
  showType: string;
}

/**
 * The listed shows that also match `where`, in the show order, whatever their type. A page reads
 * its rows and its totals from this one query. One query and the show index.
 */
async function listedShowsInOrder(db: PrismaClient, where: Prisma.ShowWhereInput): Promise<ListedShowRow[]> {
  const [index, rows] = await Promise.all([
    showIndex(db),
    db.show.findMany({
      where: allOf(listedShowWhere(), where),
      select: { id: true, placeId: true, placeNameId: true, dateYear: true, showType: { select: { name: true } } },
    }),
  ]);
  return index.sort(rows, (row) => row.id).map((row) => ({
    showId: row.id,
    placeId: row.placeId,
    placeNameId: row.placeNameId,
    dateYear: row.dateYear,
    showType: row.showType.name,
  }));
}

/** The listed shows at the public places among `placeIds` (a place and every place inside it), in the show order. */
export function listedShowsAtPlaces(db: PrismaClient, placeIds: readonly number[]): Promise<ListedShowRow[]> {
  return listedShowsInOrder(db, { placeId: { in: [...placeIds] }, place: visibleWhere("place") });
}

/** The listed shows of one public band, as billed, in the show order. */
export function bandListedShows(db: PrismaClient, bandId: number): Promise<ListedShowRow[]> {
  return listedShowsInOrder(db, { bandId, band: visibleWhere("band") });
}

/** The listed shows among `ids`, in the show order: the rows of a song page (`workPlaysAndSummary`). */
export function listedShowsWithIds(db: PrismaClient, ids: readonly number[]): Promise<ListedShowRow[]> {
  return listedShowsInOrder(db, { id: { in: [...ids] } });
}

/** The listed shows of another band where this public band played a public set, in the show order. Never counted for the band. */
export async function bandSetOnlyListedShowIds(db: PrismaClient, bandId: number): Promise<number[]> {
  const rows = await listedShowsInOrder(db, {
    OR: [{ bandId: null }, { bandId: { not: bandId } }],
    sets: { some: allOf(visibleWhere("set"), { bandId, band: visibleWhere("band") }) },
  });
  return rows.map((row) => row.showId);
}

/** A listed show's facts for the lineup rules, with its show type. */
export type ListedShowFact = ShowFact & { showType: string; /** True when the show type counts for gaps and times played; false for a studio session or an interview, which a row marks by its type. */ inStats: boolean };

/** Every listed show with its band and date: a person page's rows and totals. One query. */
export async function listedShowFacts(db: PrismaClient): Promise<ListedShowFact[]> {
  const rows = await db.show.findMany({
    where: listedShowWhere(),
    select: { id: true, bandId: true, dateYear: true, dateMonth: true, dateDay: true, band: { select: { isHunterBand: true } }, showType: { select: { name: true, includeInStats: true } } },
  });
  return rows.map(({ band, showType, ...show }) => ({ ...show, isHunterBand: band?.isHunterBand ?? false, showType: showType.name, inStats: showType.includeInStats }));
}

/** Why a show does not count: its status and whether Hunter was absent. Words come from `showNotice` (wording). */
export interface UncountedShowFact {
  status: ShowStatus;
  hunterAbsent: boolean;
}

/**
 * The shows among `ids` that the counted-show rule leaves out, with the facts that say why (item
 * 149: search lists them, marked). A counted show is not in the map. One query.
 */
export async function uncountedShowFacts(db: PrismaClient, ids: number[]): Promise<Map<number, UncountedShowFact>> {
  if (ids.length === 0) return new Map();
  return showFacts(db, { id: { in: ids }, NOT: countedShowWhere() });
}

/** The status of each show that passes `where`, and whether Hunter was absent from it. One query. */
async function showFacts(db: PrismaClient, where: Prisma.ShowWhereInput): Promise<Map<number, UncountedShowFact>> {
  const rows = await db.show.findMany({
    where,
    select: { id: true, status: true, lineup: { where: HUNTER_ABSENT, select: { id: true }, take: 1 } },
  });
  return new Map(rows.map((row) => [row.id, { status: row.status, hunterAbsent: row.lineup.length > 0 }]));
}

/** The sets and segments that Hunter sat out (items 125, 153). IDs are unique across shows. */
export interface HunterSatOutIds {
  sets: Set<number>;
  segments: Set<number>;
}

/**
 * The sets and segments of these shows that carry an absent entry for Hunter, private entries too:
 * the same rule (`HUNTER_ABSENT`) that keeps them out of every count. The show page and the show
 * cards grey these rows, so no page decides absence itself. One query, whatever the number of shows:
 * the absent entries themselves, as flat rows (HSA-601), not the sets with their entries nested.
 */
export async function hunterSatOutIds(db: PrismaClient, showIds: number[]): Promise<HunterSatOutIds> {
  if (showIds.length === 0) return { sets: new Set(), segments: new Set() };
  const entries = await db.lineupEntry.findMany({
    where: allOf(HUNTER_ABSENT, { OR: [{ set: { showId: { in: showIds } } }, { segment: { set: { showId: { in: showIds } } } }] }),
    select: { setId: true, segmentId: true },
  });
  return {
    sets: new Set(entries.flatMap((entry) => (entry.setId === null ? [] : [entry.setId]))),
    segments: new Set(entries.flatMap((entry) => (entry.segmentId === null ? [] : [entry.segmentId]))),
  };
}

/**
 * Every show that wasn't (item 149: canceled, spurious, or Hunter absent), with the facts that say
 * why, in no order. One query.
 */
export function showsThatWereNot(db: PrismaClient): Promise<Map<number, UncountedShowFact>> {
  return showFacts(db, showThatWasNotWhere());
}

/**
 * Which shows a count holds: `counted`, the counted shows of public records (the public pages; for
 * a place, a show at a private place counts at no place, not even the places above it), or `every`
 * show (the admin catalogue lists, HSA-435). The place roll-up is the same for both: `placeCounts`
 * of the places module.
 */
export type ShowRule = "counted" | "every";

/** The shows attached to each place, not rolled up, by place ID. One query. */
export async function showsAttachedToPlaces(db: PrismaClient, rule: ShowRule): Promise<Map<number, number>> {
  const where = rule === "counted" ? allOf(listedShowWhere(), { place: visibleWhere("place") }) : {};
  const rows = await db.show.groupBy({ by: ["placeId"], where, _count: { _all: true } });
  return new Map(rows.flatMap((row) => (row.placeId === null ? [] : [[row.placeId, row._count._all] as const])));
}

export interface PlaceShowRow {
  showId: number;
  placeId: number;
  placeNameId: number | null;
}

/**
 * The counted shows at the public places among `placeIds`, in the show order. The caller gives a
 * place and every place inside it (`insideOf` of the place tree). With no `placeIds`, every public
 * place: the first and last show of each (`placeSpans` of the place module, HSA-489). One query and
 * the show index.
 */
export async function countedShowsAtPlaces(db: PrismaClient, placeIds?: readonly number[]): Promise<PlaceShowRow[]> {
  const rows = await listedShowsInOrder(db, { ...(placeIds ? { placeId: { in: [...placeIds] } } : {}), place: visibleWhere("place") });
  return rows.map((row) => ({ showId: row.showId, placeId: row.placeId as number, placeNameId: row.placeNameId }));
}

export interface BandCountRow {
  bandId: number;
  total: number;
}

/**
 * The counted shows of every public band (HSA-425), or with `every` every show of every band (the
 * admin list, HSA-435). A show counts once, under the band the show is billed as. A set by another
 * band (a guest set, a Hunter solo set at a Comfort show) gives that band no count. One query.
 */
export async function showsByBand(db: PrismaClient, rule: ShowRule = "counted"): Promise<BandCountRow[]> {
  const rows = await db.show.groupBy({ by: ["bandId"], where: bandShowWhere(rule), _count: { _all: true } });
  return rows.flatMap((row) => (row.bandId === null ? [] : [{ bandId: row.bandId, total: row._count._all }]));
}

/**
 * A group of a person's or band's shows on an admin list card (HSA-536): `ids`, every show on the
 * `every` rule, in no order; `counted`, the ones the counted rule keeps (the lists' Shows columns).
 */
export interface ListedShows {
  ids: number[];
  counted: ReadonlySet<number>;
}

/** Why a listed show is not in its group's count: readers do not see it, or the counted rule leaves it out. */
export type ShowTag = "private" | "not counted";

const idsOf = (rows: ReadonlyArray<{ id: number }>) => rows.map((row) => row.id);

/** One band's shows (HSA-536): every show billed as the band, and the ones `showsByBand` counts. Two queries. */
export async function bandShows(db: PrismaClient, bandId: number): Promise<ListedShows> {
  const [every, counted] = await Promise.all(
    (["every", "counted"] as const).map((rule) => db.show.findMany({ where: allOf(bandShowWhere(rule), { bandId }), select: { id: true } })),
  );
  return { ids: idsOf(every), counted: new Set(idsOf(counted)) };
}

/**
 * The shows on whose bill a person or a band is (HSA-536). Counted: a public bill entry of a
 * public act, at a counted show. Two queries.
 */
export async function billShows(db: PrismaClient, act: { personId: number } | { bandId: number }): Promise<ListedShows> {
  const own: Prisma.BillEntryWhereInput = "personId" in act ? { actPersonId: act.personId } : { actBandId: act.bandId };
  const actSeen: Prisma.BillEntryWhereInput = "personId" in act ? { actPerson: visibleWhere("person") } : { actBand: visibleWhere("band") };
  return listedFrom(
    db.billEntry.findMany({ where: own, select: { showId: true } }),
    db.billEntry.findMany({ where: allOf(own, visibleWhere("billEntry"), actSeen, { show: listedShowWhere() }), select: { showId: true } }),
  );
}

/**
 * The shows at a place and at every place inside it (HSA-537): `placeIds` is the place and what is
 * inside it (`insideOf` of the place tree). Every show is listed; the counted ones are those
 * `placeCounts` counts with the `counted` rule (a counted show at a public place), so the list
 * card's count is the places list's Shows column. Two queries.
 */
export async function placeShows(db: PrismaClient, placeIds: readonly number[]): Promise<ListedShows> {
  const at: Prisma.ShowWhereInput = { placeId: { in: [...placeIds] } };
  const [every, counted] = await Promise.all([
    db.show.findMany({ where: at, select: { id: true } }),
    db.show.findMany({ where: allOf(listedShowWhere(), at, { place: visibleWhere("place") }), select: { id: true } }),
  ]);
  return { ids: idsOf(every), counted: new Set(idsOf(counted)) };
}

/** A group's shows from two reads of rows with a show: every row, and the rows the count keeps. */
export async function listedFrom(every: Promise<Array<{ showId: number }>>, counted: Promise<Array<{ showId: number }>>): Promise<ListedShows> {
  const [all, kept] = await Promise.all([every, counted]);
  return { ids: all.map((row) => row.showId), counted: new Set(kept.map((row) => row.showId)) };
}

/**
 * The tag of each show of `shows` that its count leaves out (HSA-536), as the song screen's list
 * tags its rows (HSA-535). "private": readers do not see the show, or the show is listed but the
 * record or entry that lists it is private. "not counted": readers see the show, but it is not
 * listed (canceled, spurious, or Hunter absent). A studio session or an interview is listed. One query.
 */
export async function showTags(db: PrismaClient, shows: ListedShows): Promise<Map<number, ShowTag>> {
  const leftOut = [...new Set(shows.ids)].filter((id) => !shows.counted.has(id));
  if (leftOut.length === 0) return new Map();
  const hidden = await db.show.findMany({
    where: { id: { in: leftOut }, OR: [listedShowWhere(), hiddenWhere("show") as Prisma.ShowWhereInput] },
    select: { id: true },
  });
  const isPrivate = new Set(idsOf(hidden));
  return new Map(leftOut.map((id) => [id, isPrivate.has(id) ? "private" : "not counted"] as const));
}

/** The shows that count for their band, on the rule of `showsByBand`. */
function bandShowWhere(rule: ShowRule): Prisma.ShowWhereInput {
  return rule === "counted" ? allOf(listedShowWhere(), { bandId: { not: null }, band: visibleWhere("band") }) : { bandId: { not: null } };
}

/** A record's shows and the years of the first and last of them that have a year (HSA-532). */
export interface ShowSpan {
  shows: number;
  first: number | null;
  last: number | null;
}

/**
 * The shows of every band as the band's public page counts them (`showsByBand`), with the years of
 * the first and last of them that have a year (HSA-532: the admin bands list). One query and the
 * show index.
 */
export async function bandShowSpans(db: PrismaClient): Promise<Map<number, ShowSpan>> {
  const [index, rows] = await Promise.all([showIndex(db), db.show.findMany({ where: bandShowWhere("counted"), select: { id: true, bandId: true } })]);
  const showsOf = new Map<number, number[]>();
  for (const row of rows) {
    if (row.bandId === null) continue;
    const ids = showsOf.get(row.bandId);
    if (ids) ids.push(row.id);
    else showsOf.set(row.bandId, [row.id]);
  }
  return new Map([...showsOf].map(([bandId, ids]) => [bandId, { shows: ids.length, ...index.yearSpan(ids) }] as const));
}

/**
 * The public band of each public set, with the set's show. It feeds the "who" filter only, never a
 * count: a show counts under its own band. A band comes from a public set only, and a private band
 * gives none. One query, once per request (React `cache`). The show's own band is read from the show index (`IndexedShow.bandId`).
 */
export function setBandPairs(db: PrismaClient): Promise<readonly { showId: number; bandId: number }[]> {
  return setBandsOnce(db);
}

const setBandsOnce = cache(async (db: PrismaClient): Promise<readonly { showId: number; bandId: number }[]> => {
  const sets = await db.set.findMany({
    where: allOf(visibleWhere("set"), { bandId: { not: null }, band: visibleWhere("band") }),
    select: { showId: true, bandId: true },
  });
  return sets.flatMap((set) => (set.bandId === null ? [] : [{ showId: set.showId, bandId: set.bandId }]));
});

/** How a segment counts in its show: a counted play, a heard word, or not at all (talk, a recording played, a private part). */
export type CountingMark = "played" | Exclude<HeardWord, "quote">;

/**
 * The counting marks of the segments of these shows, for numbering and marking the setlist:
 * `played` for a counted play, else the heard word. A segment that is in neither is not in the map.
 * One query, whatever the number of shows (`playedOrHeardWhere`).
 */
export async function countedIn(db: PrismaClient, showIds: number[]): Promise<Map<number, CountingMark>> {
  const rows = await db.segment.findMany({
    where: playedOrHeardWhere({ showId: { in: showIds } }),
    select: { id: true, extent: true, set: { select: { setType: { select: { includeInStats: true } } } } },
  });
  return new Map(rows.map((row) => [row.id, playedOrHeardMark(row)]));
}

/** A band's listed shows in short: how many, and the years of the first and last. */
export interface BandShowFacts {
  bandId: number;
  /** Listed shows, of any type (item 224). */
  shows: number;
  /** The years of the first and last listed show. */
  first: number | null;
  last: number | null;
}

/** The shows of every band that has a listed show, the band with the earliest show first (the public band list). One query and the show index. */
export async function bandShowFacts(db: PrismaClient): Promise<BandShowFacts[]> {
  const [index, facts] = await Promise.all([showIndex(db), listedShowFacts(db)]);
  const showsOf = new Map<number, ListedShowFact[]>();
  for (const show of index.sort(facts, (fact) => fact.id)) {
    if (show.bandId !== null) showsOf.set(show.bandId, [...(showsOf.get(show.bandId) ?? []), show]);
  }
  return [...showsOf].map(([bandId, shows]) => ({ bandId, shows: shows.length, ...index.yearSpan(shows.map((show) => show.id)) }));
}
