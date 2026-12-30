import { showsPageMetadata } from "@/components/ui/show/shows-page";
import { isPlainList } from "@/lib/lists/address";
import { paramsOf } from "@/lib/lists/query";
import { withoutTracking } from "@/lib/lists/tracking";
import { listFilterOf, serverQueryOf } from "@/lib/shows/show-filters";
import { periodRedirect, SHOWS_LIST } from "@/lib/shows/show-list";
import { parseShowListQuery, SHOW_LIST_KEYS } from "@/lib/validation/show-list";
import type { PageRoute } from "@/public-server/pages";
import { showListPage } from "@/public-server/stored-list";

/**
 * True when the plain shows page draws this query: every filter in it is one the pills apply in
 * place (any readable date as the date span, HSA-631; a day of any year, HSA-672; Band, Kind of
 * show, Has a recording, Has a setlist). Next.js answers the rest: a key the list's parser does not
 * read, `page`, a filter that chooses which shows load (a song, a band or person, a place, a date
 * or a day the list cannot read, the shows that weren't), and a typed year, month or date with no other filter, which
 * `src/proxy.ts` sends to its own address (`periodRedirect`). Tracking keys (`utm_source`, …) are
 * ignored.
 */
export function drawsInPlace(search: URLSearchParams): boolean {
  const own = withoutTracking(search);
  if ([...own.keys()].some((key) => key === "page" || !SHOW_LIST_KEYS.includes(key))) return false;
  const query = parseShowListQuery(paramsOf(own));
  return isPlainList(SHOWS_LIST, serverQueryOf(query)) && periodRedirect(query) === null;
}

/**
 * The shows page on the plain server (HSA-608): `/shows`, every listed show as the year page's
 * full card under the Next.js page's header and head. Next.js keeps its own `/shows` (slim rows)
 * for every query this page does not draw (`drawsInPlace`). The cards are the stored list that
 * every date address uses too (HSA-632).
 */
export const SHOWS_ROUTE: PageRoute = {
  pattern: /^\/shows$/,
  async load(_match, url, store) {
    if (!drawsInPlace(url.searchParams)) return null;
    const query = parseShowListQuery(paramsOf(withoutTracking(url.searchParams)));
    // A date in the query is the same view as its date address (HSA-631): the head and the header name it.
    const filter = listFilterOf(url.pathname, query);
    return showListPage(store, showsPageMetadata(query, filter.dates), null, filter);
  },
};
