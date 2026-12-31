import type { PrismaClient } from "@/generated/prisma/client";
import { groupsOfBands, type BandGroup, type GroupedBand } from "@/lib/band-group";
import { listedShowIds, listedShowsWithWorks, loadLineupFacts, setBandPairs, withHunterShows } from "@/lib/data/counting";
import { showIndex, type IndexedShow } from "@/lib/data/order";
import { publicPlacesInside, tree } from "@/lib/data/places";
import { allOf, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { showTypeKind, type ShowTypeKind } from "@/lib/data/wording/shows";
import { fallsOnDay, liesWithin, type PartialDateParts } from "@/lib/order/date-range";
import { appearancesOf, showsByBand, type ShowFact } from "@/lib/people/appearances";
import { publicBands, type PublicBand } from "./public-list-find";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { isSpokenWord, kindPasses, READING_SET_TYPE, type KindKey } from "@/lib/shows/show-kinds";

/**
 * The public show list (HSA-293; design 2.12): a filter on the show index, in the one show order.
 * Nothing is counted or hidden here by its own rule. The shows are the visible shows of the index;
 * the listed ones (item 189: any show type, studio sessions and interviews too) come from the
 * counting module (`listedShowIds`) unless the list wants every show. Every number here is a count
 * of results, not a stat. Filters combine with "and".
 *
 * A show belongs to a band when it is billed as that band or a public set of it is by that band.
 * `bandGroup` maps each band to one of the six groups (`src/lib/band-group.ts`).
 */

/** Every filter of the list, resolved to IDs and parts. `null` means "no filter". */
export interface ShowListFilter {
  /** Every visible show with a page, not only the listed ones: the shows that weren't too. */
  all: boolean;
  /** The shows whose whole date lies in the range; `"never"` is a date the list cannot read: no show. */
  date: { from: PartialDateParts; to: PartialDateParts } | "never" | null;
  /** The shows on this month and day of any year. */
  onDay: { month: number; day: number } | null;
  /** Shows at these places and at every place inside them. */
  placeIds: number[] | null;
  /** Listed shows where one of these works is played, in a set of any type (item 189). */
  workIds: number[] | null;
  /** Shows of these bands, or with these people on stage. */
  who: { bandIds: number[]; personIds: number[] } | null;
  /** Shows of any band in these groups (a show with no public band is Ad Hoc). */
  bands: BandGroup[] | null;
  /** The kinds of show ticked (`src/lib/shows/show-kinds.ts`; HSA-593). Unset or empty: every kind. */
  kinds?: KindKey[];
  /** Only the shows with at least one public recording. */
  withRecording?: boolean;
  /** Only the shows with a known setlist: a public segment in a public set (`hasSetlist`). */
  withSetlist?: boolean;
}

/** The IDs of the visible shows whose type is one of these kinds (`showTypeKind`). Two queries. */
async function showsOfTypeKinds(db: PrismaClient, kinds: readonly ShowTypeKind[]): Promise<Set<number>> {
  if (kinds.length === 0) return new Set();
  const types = (await db.showType.findMany({ select: { id: true, name: true } })).filter((type) => kinds.includes(showTypeKind(type.name)));
  if (types.length === 0) return new Set();
  const rows = await db.show.findMany({ where: allOf(visibleWhere("show"), { showTypeId: { in: types.map((type) => type.id) } }), select: { id: true } });
  return new Set(rows.map((row) => row.id));
}

/** The limit to some shows, first in a `where` (conventions, section 8); none for every show. */
const onlyShows = (showIds: readonly number[] | undefined) => (showIds ? [{ showId: { in: [...showIds] } }] : []);

/**
 * The IDs of the spoken word shows: every public set a Reading set (item 195, `isSpokenWord`). One
 * query, which reads only the sets of the shows that have a Reading set; `showIds` limits it to those shows.
 */
export async function spokenWordShows(db: PrismaClient, showIds?: readonly number[]): Promise<Set<number>> {
  const reading = allOf(visibleWhere("set"), { setType: { name: READING_SET_TYPE } });
  const rows = await db.set.findMany({ where: allOf(...onlyShows(showIds), visibleWhere("set"), { show: { sets: { some: reading } } }), select: { showId: true, setType: { select: { name: true } } } });
  const types = new Map<number, string[]>();
  for (const row of rows) {
    const list = types.get(row.showId);
    if (list) list.push(row.setType.name);
    else types.set(row.showId, [row.setType.name]);
  }
  return new Set([...types].flatMap(([showId, names]) => (isSpokenWord(names) ? [showId] : [])));
}

/** The kinds of every show: studio sessions, interviews and spoken word. Three queries. */
async function showKindSets(db: PrismaClient): Promise<{ studio: Set<number>; interviews: Set<number>; spoken: Set<number> }> {
  const [studio, interviews, spoken] = await Promise.all([showsOfTypeKinds(db, ["studio"]), showsOfTypeKinds(db, ["interview"]), spokenWordShows(db)]);
  return { studio, interviews, spoken };
}

/** The IDs of the shows with at least one public recording; `showIds` limits the read to those shows. One query. */
export async function showsWithRecording(db: PrismaClient, showIds?: readonly number[]): Promise<Set<number>> {
  const rows = await db.recording.findMany({ where: allOf(...onlyShows(showIds), visibleWhere("recording")), distinct: ["showId"], select: { showId: true } });
  return new Set(rows.map((row) => row.showId));
}

/**
 * The IDs of the shows with a known setlist: a public set holds a public segment. It is the rule
 * of `hasSetlist` (`src/lib/shows/setlist.ts`), as one query. `showIds` limits the read to those
 * shows (the show editor's tapes line, HSA-628). One query.
 */
export async function showsWithSetlist(db: PrismaClient, showIds?: readonly number[]): Promise<Set<number>> {
  const rows = await db.set.findMany({
    where: allOf(...onlyShows(showIds), visibleWhere("set"), { segments: { some: visibleWithin("segment", "set") } }),
    distinct: ["showId"],
    select: { showId: true },
  });
  return new Set(rows.map((row) => row.showId));
}

export interface ShowListResult {
  /** The shows that pass every filter, in the show order. */
  shows: IndexedShow[];
  /** Every show the list may hold, before any filter, in the show order: a period page's Years panel counts them (HSA-594). */
  listed: IndexedShow[];
  /** The shows that pass every filter but the band choice: what each band chip counts from. */
  beforeBands: IndexedShow[];
  /** Each year's count of shows after the band choice, before the date filter: the year strip. */
  years: { year: number; count: number }[];
  /** The public bands of each show (billed, and by a public set). */
  bandsOfShow: Map<number, Set<number>>;
  /** The public bands by ID. */
  bands: Map<number, PublicBand>;
  /** The first and last year of every show the list may hold, before any filter: the Years panel's ends. Null with no dated show. */
  span: { first: number; last: number } | null;
}

/** The first and last year among the shows (`countByYear` puts the years in order), or null when none has a year. */
function yearSpanOf(shows: readonly IndexedShow[]): { first: number; last: number } | null {
  const years = countByYear(shows);
  const [first, last] = [years[0], years.at(-1)];
  return first && last ? { first: first.year, last: last.year } : null;
}

/** The IDs of the shows of each of these people, by the rules of their pages: the lineup (`appearancesOf`), and Hunter at every show (`withHunterShows`). */
async function showsOfEachPerson(db: PrismaClient, personIds: readonly number[], facts: ShowFact[]): Promise<Map<number, Set<number>>> {
  const out = new Map<number, Set<number>>();
  if (personIds.length === 0) return out;
  // Only the matched people's entries are read, not every entry of the archive.
  const wanted = [...new Set(personIds)];
  const [entries, people] = await Promise.all([loadLineupFacts(db, wanted), db.person.findMany({ where: { id: { in: wanted } }, select: { id: true, key: true } })]);
  const byBand = showsByBand(facts);
  const ids = new Set(facts.map((fact) => fact.id));
  const ofPerson = new Map<number, typeof entries>();
  for (const entry of entries) ofPerson.set(entry.personId, [...(ofPerson.get(entry.personId) ?? []), entry]);
  for (const person of people) out.set(person.id, new Set(withHunterShows(person, appearancesOf(ofPerson.get(person.id) ?? [], byBand, ids), facts).map((one) => one.showId)));
  return out;
}

/** The IDs of the shows of these people, by the lineup rules of their pages (`appearancesOf`). */
async function showsOfPeople(db: PrismaClient, personIds: number[], facts: ShowFact[]): Promise<Set<number>> {
  return new Set([...(await showsOfEachPerson(db, personIds, facts)).values()].flatMap((ids) => [...ids]));
}

/** The facts the lineup rules read about each show: its band, and whether that band is Hunter's. */
const lineupFactsOf = (shows: readonly IndexedShow[], bands: Map<number, PublicBand>): ShowFact[] => shows.map((show) => ({ ...show, isHunterBand: bands.get(show.bandId ?? -1)?.isHunterBand ?? false }));

/**
 * The listed shows of each public band and of each of these people, by the rules of the show
 * list's "who" filter (HSA-673): a band's own shows and sets, a person's appearances. The place
 * list's "Band or player" reads them, so a venue's count is the shows the show list finds. `withAll`: every visible show, the shows that weren't too.
 */
export async function showsOfEachWho(db: PrismaClient, personIds: readonly number[], withAll = false): Promise<{ bands: Map<number, Set<number>>; people: Map<number, Set<number>> }> {
  const all = await filterShows(db, { all: withAll, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: null });
  const bands = new Map<number, Set<number>>();
  for (const [showId, ids] of all.bandsOfShow) for (const id of ids) bands.set(id, (bands.get(id) ?? new Set<number>()).add(showId));
  return { bands, people: await showsOfEachPerson(db, personIds, lineupFactsOf(all.listed, all.bands)) };
}

/** The public bands of each visible show: the billed band, and the band of each public set. Only the "who" filter reads them; the chips use the show's own band. */
function bandsOfShows(shows: readonly IndexedShow[], sets: readonly { showId: number; bandId: number }[], bands: Map<number, PublicBand>) {
  const out = new Map<number, Set<number>>();
  const add = (showId: number, bandId: number) => out.set(showId, (out.get(showId) ?? new Set<number>()).add(bandId));
  const visible = new Set(shows.map((show) => show.id));
  for (const show of shows) if (show.bandId !== null && bands.has(show.bandId)) add(show.id, show.bandId);
  for (const set of sets) if (visible.has(set.showId)) add(set.showId, set.bandId);
  return out;
}

/**
 * The one band group of a show: the group of the show's own band. One show is one performance, so
 * the bands of its sets add no group. A show with no public band is Ad Hoc.
 */
export function groupOfShow(show: IndexedShow, bands: Map<number, PublicBand>): BandGroup {
  return groupOfBand(show.bandId === null ? undefined : bands.get(show.bandId));
}

/** The band group of a show whose own public band is `band` (`groupOfShow`). */
export const groupOfBand = (band: GroupedBand | null | undefined): BandGroup => [...groupsOfBands(band ? [band] : [])][0];

/** The shows that pass the filter, in the show order. The filter runs in memory on the show index. */
export async function filterShows(db: PrismaClient, filter: ShowListFilter, known?: PublicBand[]): Promise<ShowListResult> {
  const [index, listed, sets, bandList] = await Promise.all([
    showIndex(db),
    filter.all ? null : listedShowIds(db).then((ids) => new Set(ids)),
    setBandPairs(db),
    known ?? publicBands(db),
  ]);
  const bands = new Map(bandList.map((band) => [band.id, band]));
  const base = index.shows.filter((show) => show.hasPage && (listed === null || listed.has(show.id)));
  const bandsOfShow = bandsOfShows(base, sets, bands);
  const kinds = filter.kinds && filter.kinds.length > 0 ? filter.kinds : null;
  const [inPlaces, played, ofPeople, kindSets, recorded, withSetlist] = await Promise.all([
    filter.placeIds ? tree(db).then((places) => publicPlacesInside(places, filter.placeIds ?? [])) : null,
    filter.workIds ? listedShowsWithWorks(db, filter.workIds).then((ids) => new Set(ids)) : null,
    filter.who ? showsOfPeople(db, filter.who.personIds, lineupFactsOf(base, bands)) : null,
    kinds ? showKindSets(db) : null,
    filter.withRecording ? showsWithRecording(db) : null,
    filter.withSetlist ? showsWithSetlist(db) : null,
  ]);
  const { date, onDay, who } = filter;
  // Every filter but the date and the band choice.
  const undated = base.filter((show) => {
    if (kinds && kindSets && !kindPasses({ studio: kindSets.studio.has(show.id), interviews: kindSets.interviews.has(show.id), spoken: kindSets.spoken.has(show.id) }, kinds)) return false;
    if (recorded && !recorded.has(show.id)) return false;
    if (withSetlist && !withSetlist.has(show.id)) return false;
    if (inPlaces && !(show.placeId !== null && inPlaces.has(show.placeId))) return false;
    if (played && !played.has(show.id)) return false;
    if (who && !(ofPeople?.has(show.id) || [...(bandsOfShow.get(show.id) ?? [])].some((id) => who.bandIds.includes(id)))) return false;
    return true;
  });
  const beforeBands = undated.filter((show) => {
    if (date === "never") return false;
    if (date && !liesWithin({ year: show.dateYear, month: show.dateMonth, day: show.dateDay }, date.from, date.to)) return false;
    return !(onDay && !fallsOnDay(show, onDay.month, onDay.day));
  });
  const choice = filter.bands;
  const inChoice = (show: IndexedShow) => !choice || choice.includes(groupOfShow(show, bands));
  const shows = beforeBands.filter(inChoice);
  return { shows, listed: base, beforeBands, years: countByYear(undated.filter(inChoice)), span: yearSpanOf(base), bandsOfShow, bands };
}

/** How many of the shows each band group has. A show counts once, under its own band's group, so the groups add up to the shows. */
export function countByGroup(shows: readonly IndexedShow[], bands: Map<number, PublicBand>): Map<BandGroup, number> {
  const out = new Map<BandGroup, number>();
  for (const show of shows) {
    const group = groupOfShow(show, bands);
    out.set(group, (out.get(group) ?? 0) + 1);
  }
  return out;
}

/** How many of the shows each year has, earliest year first. A show with no year has no year page and is left out. */
export function countByYear(shows: readonly IndexedShow[]): { year: number; count: number }[] {
  const out = new Map<number, number>();
  for (const show of shows) if (show.dateYear !== null) out.set(show.dateYear, (out.get(show.dateYear) ?? 0) + 1);
  return [...out].sort((a, b) => a[0] - b[0]).map(([year, count]) => ({ year, count }));
}

/** Every year with a listed show that has a page, earliest first: the year pages. */
export async function showYears(db: PrismaClient): Promise<number[]> {
  const { shows } = await filterShows(db, { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: null });
  return countByYear(shows).map((one) => one.year);
}

/**
 * What the shows page's browser filters compare (HSA-591), for each of these shows: its date's
 * known parts (HSA-631: the date filter's partial-date rule, as `liesWithin` above), its band group, its kind of show, a public recording, a known setlist. The same rules as the server
 * filters above (`groupOfShow`, `showsOfTypeKinds`, `showsWithRecording`, `showsWithSetlist`), so a
 * filter in the browser lists the same shows as the server would. Five queries.
 */
export async function flagsOfShows(db: PrismaClient, shows: readonly IndexedShow[], bands: Map<number, PublicBand>, options: { onlyThese?: boolean } = {}): Promise<ShowFlags[]> {
  // A page of a few chosen shows (a band's, HSA-675) reads the recordings and sets of those shows only.
  const ids = options.onlyThese ? shows.map((show) => show.id) : undefined;
  const [{ studio, interviews, spoken }, recorded, withSetlist] = await Promise.all([showKindSets(db), showsWithRecording(db, ids), showsWithSetlist(db, ids)]);
  return shows.map((show) =>
    showFlagsOf(show, {
      group: groupOfShow(show, bands),
      kind: studio.has(show.id) ? "studio" : interviews.has(show.id) ? "interview" : "other",
      spoken: spoken.has(show.id),
      rec: recorded.has(show.id),
      setlist: withSetlist.has(show.id),
    }),
  );
}

/** One show's facts for the browser filters, from its date and what its page's read already knows of it. Pure. */
export function showFlagsOf(show: Pick<IndexedShow, "id" | "dateYear" | "dateMonth" | "dateDay">, facts: Pick<ShowFlags, "group" | "kind" | "spoken" | "rec" | "setlist">): ShowFlags {
  return {
    id: show.id,
    year: show.dateYear,
    month: show.dateYear === null ? null : show.dateMonth,
    day: show.dateYear === null || show.dateMonth === null ? null : show.dateDay,
    ...facts,
  };
}
