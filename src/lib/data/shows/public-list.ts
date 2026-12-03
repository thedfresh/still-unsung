import type { PrismaClient } from "@/generated/prisma/client";
import { bandGroup, type BandGroup } from "@/lib/band-group";
import { countedShowIds, loadLineupFacts, setBandPairs, showsWithPlays } from "@/lib/data/counting";
import { showIndex, type IndexedShow } from "@/lib/data/order";
import { visiblePlacesInside } from "@/lib/data/places";
import { fallsOnDay, liesWithin, type PartialDateParts } from "@/lib/order/date-range";
import { appearancesOf, showsByBand, type ShowFact } from "@/lib/people/appearances";
import { publicBands, type PublicBand } from "./public-list-find";

/**
 * The public show list (HSA-293; design 2.12): a filter on the show index, in the one show order.
 * Nothing is counted or hidden here by its own rule. The shows are the visible shows of the index;
 * the counted ones come from the counting module (`countedShowIds`) unless the list wants every
 * show. Filters combine with "and".
 *
 * A show belongs to a band when it is billed as that band or a public set of it is by that band.
 * `bandGroup` maps each band to one of the six groups (`src/lib/band-group.ts`).
 */

/** Every filter of the list, resolved to IDs and parts. `null` means "no filter". */
export interface ShowListFilter {
  /** Every visible show with a page, not only the counted ones. */
  all: boolean;
  /** The shows whose whole date lies in the range; `"never"` is a date the list cannot read: no show. */
  date: { from: PartialDateParts; to: PartialDateParts } | "never" | null;
  /** The shows on this month and day of any year. */
  onDay: { month: number; day: number } | null;
  /** Shows at these places and at every place inside them. */
  placeIds: number[] | null;
  /** Shows with a counted play of these works. */
  workIds: number[] | null;
  /** Shows of these bands, or with these people on stage. */
  who: { bandIds: number[]; personIds: number[] } | null;
  /** Shows of these bands, or of any band in these groups. */
  bands: { ids: number[]; groups: BandGroup[] } | null;
}

export interface ShowListResult {
  /** The shows that pass every filter, in the show order. */
  shows: IndexedShow[];
  /** The shows that pass every filter but the band choice: what each band chip counts from. */
  beforeBands: IndexedShow[];
  /** The public bands of each show (billed, and by a public set). */
  bandsOfShow: Map<number, Set<number>>;
  /** The public bands by ID. */
  bands: Map<number, PublicBand>;
}

/** The IDs of the shows of these people, by the lineup rules of their pages (`appearancesOf`). */
async function showsOfPeople(db: PrismaClient, personIds: number[], facts: ShowFact[]): Promise<Set<number>> {
  const out = new Set<number>();
  if (personIds.length === 0) return out;
  const entries = await loadLineupFacts(db, null);
  const byBand = showsByBand(facts);
  const ids = new Set(facts.map((fact) => fact.id));
  for (const personId of new Set(personIds)) {
    for (const appearance of appearancesOf(entries.filter((entry) => entry.personId === personId), byBand, ids)) out.add(appearance.showId);
  }
  return out;
}

/** The public bands of each visible show: the billed band, and the band of each public set. */
function bandsOfShows(shows: readonly IndexedShow[], sets: { showId: number; bandId: number }[], bands: Map<number, PublicBand>) {
  const out = new Map<number, Set<number>>();
  const add = (showId: number, bandId: number) => out.set(showId, (out.get(showId) ?? new Set<number>()).add(bandId));
  const visible = new Set(shows.map((show) => show.id));
  for (const show of shows) if (show.bandId !== null && bands.has(show.bandId)) add(show.id, show.bandId);
  for (const set of sets) if (visible.has(set.showId)) add(set.showId, set.bandId);
  return out;
}

/** Does the show have a band the choice names, by ID or by group? */
function hasChosenBand(bandIds: Set<number> | undefined, choice: NonNullable<ShowListFilter["bands"]>, bands: Map<number, PublicBand>): boolean {
  return [...(bandIds ?? [])].some((id) => choice.ids.includes(id) || choice.groups.includes(bandGroup(bands.get(id))));
}

/** The shows that pass the filter, in the show order. The filter runs in memory on the show index. */
export async function filterShows(db: PrismaClient, filter: ShowListFilter, known?: PublicBand[]): Promise<ShowListResult> {
  const [index, counted, sets, bandList] = await Promise.all([
    showIndex(db),
    filter.all ? null : countedShowIds(db).then((ids) => new Set(ids)),
    setBandPairs(db),
    known ?? publicBands(db),
  ]);
  const bands = new Map(bandList.map((band) => [band.id, band]));
  const base = index.shows.filter((show) => show.slug !== null && (counted === null || counted.has(show.id)));
  const bandsOfShow = bandsOfShows(base, sets, bands);
  const [inPlaces, played, ofPeople] = await Promise.all([
    filter.placeIds ? visiblePlacesInside(filter.placeIds, db) : null,
    filter.workIds ? showsWithPlays(db, filter.workIds).then((ids) => new Set(ids)) : null,
    filter.who ? showsOfPeople(db, filter.who.personIds, base.map((show) => ({ ...show, isHunterBand: bands.get(show.bandId ?? -1)?.isHunterBand ?? false }))) : null,
  ]);
  const { date, onDay, who } = filter;
  const beforeBands = base.filter((show) => {
    if (date === "never") return false;
    if (date && !liesWithin({ year: show.dateYear, month: show.dateMonth, day: show.dateDay }, date.from, date.to)) return false;
    if (onDay && !fallsOnDay(show, onDay.month, onDay.day)) return false;
    if (inPlaces && !(show.placeId !== null && inPlaces.has(show.placeId))) return false;
    if (played && !played.has(show.id)) return false;
    if (who && !(ofPeople?.has(show.id) || [...(bandsOfShow.get(show.id) ?? [])].some((id) => who.bandIds.includes(id)))) return false;
    return true;
  });
  const choice = filter.bands;
  const shows = choice ? beforeBands.filter((show) => hasChosenBand(bandsOfShow.get(show.id), choice, bands)) : beforeBands;
  return { shows, beforeBands, bandsOfShow, bands };
}

/** How many of the shows each band has, by band ID. */
export function countByBand(shows: readonly IndexedShow[], bandsOfShow: Map<number, Set<number>>): Map<number, number> {
  const out = new Map<number, number>();
  for (const show of shows) for (const id of bandsOfShow.get(show.id) ?? []) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}

/** How many of the shows each band group has (a show with several bands counts once in each group). */
export function countByGroup(shows: readonly IndexedShow[], bandsOfShow: Map<number, Set<number>>, bands: Map<number, PublicBand>): Map<BandGroup, number> {
  const out = new Map<BandGroup, number>();
  for (const show of shows) {
    for (const group of new Set([...(bandsOfShow.get(show.id) ?? [])].map((id) => bandGroup(bands.get(id))))) out.set(group, (out.get(group) ?? 0) + 1);
  }
  return out;
}

/** Every year with a visible show that has a page and counts, earliest first: the year pages. */
export async function showYears(db: PrismaClient): Promise<number[]> {
  const [index, counted] = await Promise.all([showIndex(db), countedShowIds(db).then((ids) => new Set(ids))]);
  const years = new Set<number>();
  for (const show of index.shows) if (show.slug !== null && show.dateYear !== null && counted.has(show.id)) years.add(show.dateYear);
  return [...years].sort((a, b) => a - b);
}
