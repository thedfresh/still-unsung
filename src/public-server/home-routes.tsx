import { HomePage, homePageMetadata } from "@/components/ui/home/home-page";
import { SearchArticle, searchPageMetadata, searchText } from "@/components/ui/search/search-page";
import type { PageRoute } from "@/public-server/pages";
import { paramsOf } from "@/lib/lists/query";
import { RECORD_BAR_KEYS } from "@/lib/shows/record-bars";

/**
 * The home page on the plain server (HSA-613): `/`, drawn by the component the Next.js route
 * draws. It reads no query, as the Next.js page does, so any query key is allowed.
 */
export const HOME_ROUTE: PageRoute = {
  pattern: /^\/$/,
  load: async () => ({ metadata: await homePageMetadata(), body: <HomePage /> }),
};

/**
 * The search results page on the plain server (HSA-613): `/search`, with `q` and the keys of its
 * filter row (HSA-678). An address with another key (a tracking key, `page`) goes to Next.js.
 */
export const SEARCH_ROUTE: PageRoute = {
  pattern: /^\/search$/,
  async load(_match, url) {
    if ([...url.searchParams.keys()].some((key) => key !== "q" && !RECORD_BAR_KEYS.includes(key))) return null;
    const params = paramsOf(url.searchParams);
    return { metadata: await searchPageMetadata(), body: <SearchArticle text={Promise.resolve(searchText(url.searchParams.getAll("q")))} params={Promise.resolve(params)} /> };
  },
};
