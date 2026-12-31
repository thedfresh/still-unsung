import { parseShowListQuery, SHOW_LIST_KEYS } from "@/lib/validation/show-list";
import { readShowListQuery } from "@/lib/data/public/show-list";
import { paramsOf } from "@/lib/lists/query";
import { withoutTracking } from "@/lib/lists/tracking";
import { listFilterOf } from "@/lib/shows/show-filters";
import { periodRedirect } from "@/lib/shows/show-list";
import type { PageRoute } from "@/public-server/pages";
import { showListPage } from "@/public-server/stored-list";

/**
 * True when the plain server draws this query: every filter of the list, alone or combined
 * (HSA-674). Next.js answers the rest: a key the list's parser does not read, `page`, and a typed
 * year, month or date with no other filter, which `src/proxy.ts` sends to its own address
 * (`periodRedirect`). Tracking keys (`utm_source`, …) are ignored.
 */
export function drawsQuery(search: URLSearchParams): boolean {
  const own = withoutTracking(search);
  if ([...own.keys()].some((key) => key === "page" || !SHOW_LIST_KEYS.includes(key))) return false;
  return periodRedirect(parseShowListQuery(paramsOf(own))) === null;
}

/**
 * The shows page on the plain server (HSA-608): `/shows` under any filters, with the header, the
 * head and the rows that Next.js draws. With no filter of the server's own, the cards are the
 * stored list that every date address uses too (HSA-632).
 */
export const SHOWS_ROUTE: PageRoute = {
  pattern: /^\/shows$/,
  async load(_match, url, store) {
    if (!drawsQuery(url.searchParams)) return null;
    const query = await readShowListQuery(paramsOf(withoutTracking(url.searchParams)));
    return showListPage(store, query, null, listFilterOf(url.pathname, query));
  },
};
