import type { PrismaClient } from "@/generated/prisma/client";
import { bandListedShows, listedShowsAtPlaces, listedShowsWithIds, workPlaysAndSummary, type ListedShowRow } from "@/lib/data/counting";
import { loadPublicWorkRow } from "./work-queries";
import { insideOf, tree } from "@/lib/data/places";
import { filterShows } from "@/lib/data/shows/public-list";
import { getPrisma } from "@/lib/db";
import type { SearchParams } from "@/lib/lists/query";
import { hasLinkFilters, NO_LINK_FILTERS, type FilterBar, type FixedRecord } from "@/lib/shows/link-filters";
import { barQuery, type RecordFilters } from "@/lib/shows/record-bars";
import { serverQueryOf } from "@/lib/shows/show-filters";
import { loadPublicBandRow } from "./band-queries";
import { loadPublicPersonRow } from "./person-queries";
import { resolve } from "./show-list";

/**
 * The shows of a record page under its filter row (HSA-676): the record's own listed shows that
 * also pass the address's names (a band or player, a venue, a song), by the show list's rules
 * (`filterShows`). The dates, the kinds and the switches filter in the browser, as on Shows.
 */

/** The shows a record page lists, before any filter, as the page reads them; none for a record that is not public. */
export async function listedShowsOf(record: FixedRecord, db: PrismaClient): Promise<ListedShowRow[]> {
  switch (record.kind) {
    case "Place": {
      const places = await tree(db);
      const place = [...places.byId.values()].find((one) => one.slug === record.slug && one.shown);
      return place ? listedShowsAtPlaces(db, insideOf(places.children, place.id)) : [];
    }
    case "Band": {
      const band = await loadPublicBandRow(db, record.slug);
      return band ? bandListedShows(db, band.id) : [];
    }
    case "Work": {
      const work = await loadPublicWorkRow(db, record.slug);
      if (!work) return [];
      // Every row of the page, a fragment or a quote too: the page's own row rule.
      const { plays } = await workPlaysAndSummary(db, work.id);
      return listedShowsWithIds(db, plays.map((play) => play.showId));
    }
    case "Person": {
      // The search page's best match (HSA-678): the shows the show list's "who" filter gives the person.
      const person = await loadPublicPersonRow(db, record.slug);
      if (!person) return [];
      const { shows } = await filterShows(db, { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: { bandIds: [], personIds: [person.id] }, bands: null });
      return listedShowsWithIds(db, shows.map((show) => show.id));
    }
  }
}

/** The filters of a record page's address, for its row (`bar`); null for a page or a tab with no row, which filters nothing. */
export async function recordFilters(bar: FilterBar | null, params: SearchParams, db: PrismaClient = getPrisma()): Promise<RecordFilters | null> {
  if (!bar) return null;
  const query = barQuery(bar, params);
  if (!hasLinkFilters(query)) return { bar, links: NO_LINK_FILTERS, passing: null };
  const { filter, links } = await resolve(serverQueryOf(query), db);
  const { shows } = await filterShows(db, filter);
  return { bar, links, passing: new Set(shows.map((show) => show.id)) };
}
