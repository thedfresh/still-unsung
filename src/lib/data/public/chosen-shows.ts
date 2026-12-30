import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showIndex } from "@/lib/data/order";
import { flagsOfShows } from "@/lib/data/shows/public-list";
import { publicBands } from "@/lib/data/shows/public-list-find";
import type { ShowFlags } from "@/lib/shows/show-filters";

/**
 * Shows a page chose itself (the search results, HSA-597; a band's shows, HSA-675): their rows of
 * the show index, and the facts the pill row and the key facts compare (`flagsOfShows`), by the
 * same rules as the shows page.
 */

/** The shows of the index with these IDs, in the order of the IDs, and the public bands: what `flagsOfShows` reads. */
export async function indexedShows(ids: readonly number[], db: PrismaClient) {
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
