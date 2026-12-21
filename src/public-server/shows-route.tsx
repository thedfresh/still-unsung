import { SHOWS_ARTICLE_CLASS, ShowsBody, showsPageMetadata } from "@/components/ui/show/shows-page";
import { lastAppliedChange } from "@/lib/data/changes/last-change";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import { isPlainList, listHref } from "@/lib/lists/address";
import { paramsOf } from "@/lib/lists/query";
import { withoutTracking } from "@/lib/lists/tracking";
import { browserFilterOf, serverQueryOf } from "@/lib/shows/show-filters";
import { periodRedirect, SHOWS_LIST } from "@/lib/shows/show-list";
import { parseShowListQuery, SHOW_LIST_KEYS } from "@/lib/validation/show-list";
import type { PageRoute } from "@/public-server/pages";

/**
 * True when the plain shows page draws this query: every filter in it is one the pills apply in
 * place (any readable date as the date span, HSA-631; Band, Kind of show, Has a recording, Has a
 * setlist). Next.js answers the rest: a key the list's parser does not read, `page`, a filter that
 * chooses which shows load (a song, a band or person, a place, a day of the year, a date the list
 * cannot read, the shows that weren't), and a typed year, month or date with no other filter, which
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
 * The address the page is drawn and stored for (HSA-614): the list's own address of the query, so
 * tracking keys, key order and default values all give the same stored page. Null when the plain
 * page does not draw the query.
 */
export function storedShowsAddress(url: URL): URL | null {
  if (!drawsInPlace(url.searchParams)) return null;
  const query = parseShowListQuery(paramsOf(withoutTracking(url.searchParams)));
  return new URL(listHref(SHOWS_LIST, query), url);
}

/**
 * The shows page on the plain server (HSA-608): `/shows`, every listed show as the year page's
 * full card under the Next.js page's header and head. Next.js keeps its own `/shows` (slim rows)
 * for every query this page does not draw (`drawsInPlace`). The server stores the finished page and
 * sends it again until the archive changes (HSA-614).
 */
export const SHOWS_ROUTE: PageRoute = {
  pattern: /^\/shows$/,
  async load(_match, url) {
    if (!drawsInPlace(url.searchParams)) return null;
    const query = parseShowListQuery(paramsOf(withoutTracking(url.searchParams)));
    // A date in the query is the same view as its date address (HSA-631): the head names it.
    const [metadata, list] = await Promise.all([showsPageMetadata(query, browserFilterOf(query).dates), listEveryShowCard()]);
    return {
      metadata,
      body: (
        <article className={SHOWS_ARTICLE_CLASS}>
          <ShowsBody list={list} />
        </article>
      ),
    };
  },
  stored: { address: storedShowsAddress, changedAt: () => lastAppliedChange() },
};
