import { PERIOD_ARTICLE_CLASS } from "@/components/ui/show/period-page";
import { EveryShowCards, ShowsHeader, showsPageMetadata } from "@/components/ui/show/shows-page";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import { isPlainList } from "@/lib/lists/address";
import { paramsOf } from "@/lib/lists/query";
import { serverQueryOf } from "@/lib/shows/show-filters";
import { periodRedirect, SHOWS_LIST } from "@/lib/shows/show-list";
import { parseShowListQuery, SHOW_LIST_KEYS } from "@/lib/validation/show-list";
import type { PageRoute } from "@/public-server/pages";

/**
 * True when the plain shows page draws this query: every filter in it is one the pills apply in
 * place (Years as a span of years, Band, Kind of show, Has a recording, Has a setlist). Next.js
 * answers the rest: a key the list's parser does not read, `page`, a filter that chooses which
 * shows load (a song, a band or person, a place, a day of the year, a date that is not a span of
 * years, the shows that weren't), and a typed year, month or date with no other filter, which
 * `src/proxy.ts` sends to its own page (`periodRedirect`).
 */
export function drawsInPlace(search: URLSearchParams): boolean {
  if ([...search.keys()].some((key) => key === "page" || !SHOW_LIST_KEYS.includes(key))) return false;
  const query = parseShowListQuery(paramsOf(search));
  return isPlainList(SHOWS_LIST, serverQueryOf(query)) && periodRedirect(query) === null;
}

/**
 * The shows page on the plain server (HSA-608): `/shows`, every listed show as the year page's
 * full card under the Next.js page's header and head. Next.js keeps its own `/shows` (slim rows)
 * for every query this page does not draw (`drawsInPlace`).
 */
export const SHOWS_ROUTE: PageRoute = {
  pattern: /^\/shows$/,
  async load(_match, url) {
    if (!drawsInPlace(url.searchParams)) return null;
    const [metadata, list] = await Promise.all([showsPageMetadata(parseShowListQuery(paramsOf(url.searchParams))), listEveryShowCard()]);
    return {
      metadata,
      body: (
        <article className={PERIOD_ARTICLE_CLASS}>
          <ShowsHeader />
          <EveryShowCards list={list} />
        </article>
      ),
    };
  },
};
