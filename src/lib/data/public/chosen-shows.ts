import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { readCardsAndDates, readShowDates, type ShowDateRow } from "@/lib/data/cards";
import { showIndex } from "@/lib/data/order";
import { flagsOfShows, groupOfBand, showFlagsOf, showsWithSetlist, spokenWordShows } from "@/lib/data/shows/public-list";
import { publicBands } from "@/lib/data/shows/public-list-find";
import { showTypeKind } from "@/lib/data/wording";
import type { ShowFlags } from "@/lib/shows/show-filters";
import type { ShowsOrDates } from "./card-types";

/**
 * Shows a page chose itself (the search results, HSA-597; a band's shows, HSA-675): their rows of
 * the show index, and the facts the pill row and the key facts compare (`flagsOfShows`), by the
 * same rules as the shows page.
 */

/** The shows of the index with these IDs, in the order of the IDs, and the public bands: what `flagsOfShows` reads. */
async function indexedShows(ids: readonly number[], db: PrismaClient) {
  const wanted = new Set(ids);
  const [index, bandList] = await Promise.all([showIndex(db), publicBands(db)]);
  const found = new Map(index.shows.filter((show) => wanted.has(show.id)).map((show) => [show.id, show]));
  return { shows: ids.flatMap((id) => found.get(id) ?? []), bands: new Map(bandList.map((band) => [band.id, band])) };
}

/** The first and last known year of these shows; null when none has a year. */
export function spanOf(flags: readonly ShowFlags[]): { first: number; last: number } | null {
  const years = flags.flatMap((one) => (one.year === null ? [] : [one.year]));
  return years.length > 0 ? { first: Math.min(...years), last: Math.max(...years) } : null;
}

/**
 * The browser facts of these shows, in the order of the IDs, with the ends of their years: what the
 * pill row and the key facts read (`listFacts`).
 */
export async function flagsOfShowIds(ids: readonly number[], db: PrismaClient = getPrisma()): Promise<{ flags: ShowFlags[]; span: { first: number; last: number } | null }> {
  if (ids.length === 0) return { flags: [], span: null };
  const { shows, bands } = await indexedShows(ids, db);
  const flags = await flagsOfShows(db, shows, bands, { onlyThese: true });
  return { flags, span: spanOf(flags) };
}

/**
 * The same facts as `flagsOfShowIds`, from a read of the shows that a page has made already
 * (`readShowDates`): it knows each show's date, band, type and recordings. `spoken` and `setlist`
 * are the spoken word shows and the shows with a setlist (`spokenWordShows`, `showsWithSetlist`).
 */
export function flagsOfDates(shows: readonly ShowDateRow[], { spoken, setlist }: { spoken: ReadonlySet<number>; setlist: ReadonlySet<number> }): ShowFlags[] {
  return shows.map(({ date, band, showType }) =>
    showFlagsOf({ id: date.id, ...date.date }, { group: groupOfBand(band), kind: showTypeKind(showType), spoken: spoken.has(date.id), rec: date.hasRecording, setlist: setlist.has(date.id) }),
  );
}

/**
 * The shows a band or place page lists, in the order of the IDs, with their facts. The setlists
 * are read only for a page that draws them (`setlists`); a list of dates knows only that a show
 * has one. A fixed number of queries, all started together, whatever the number of shows.
 */
export async function readListedShows(ids: readonly number[], setlists: boolean, db: PrismaClient): Promise<ShowsOrDates> {
  if (ids.length === 0) return { kind: "dates", shows: { rows: [], flags: [], span: null } };
  if (setlists) {
    const [{ cards, dates }, spoken] = await Promise.all([readCardsAndDates(ids, db), spokenWordShows(db, ids)]);
    const flags = flagsOfDates(ids.flatMap((id) => dates.get(id) ?? []), { spoken, setlist: new Set(cards.flatMap((card) => (card.listed ? [card.id] : []))) });
    return { kind: "setlists", shows: { rows: cards, flags, span: spanOf(flags) } };
  }
  const [read, spoken, setlist] = await Promise.all([readShowDates(ids, db), spokenWordShows(db, ids), showsWithSetlist(db, ids)]);
  const shows = ids.flatMap((id) => read.get(id) ?? []);
  const flags = flagsOfDates(shows, { spoken, setlist });
  return { kind: "dates", shows: { rows: shows.map(({ date }) => ({ ...date, listed: setlist.has(date.id) })), flags, span: spanOf(flags) } };
}
