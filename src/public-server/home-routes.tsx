import { HomePage, homePageMetadata } from "@/components/ui/home/home-page";
import { SearchArticle, searchPageMetadata, searchText } from "@/components/ui/search/search-page";
import type { PageRoute } from "@/public-server/pages";

/**
 * The home page on the plain server (HSA-613): `/`, drawn by the component the Next.js route
 * draws. It reads no query, as the Next.js page does, so any query key is allowed.
 */
export const HOME_ROUTE: PageRoute = {
  pattern: /^\/$/,
  load: async () => ({ metadata: await homePageMetadata(), body: <HomePage /> }),
};

/**
 * The search results page on the plain server (HSA-613): `/search`, with no query or with `q`
 * only. An address with another key (a tracking key, `page`) goes to Next.js.
 */
export const SEARCH_ROUTE: PageRoute = {
  pattern: /^\/search$/,
  async load(_match, url) {
    if ([...url.searchParams.keys()].some((key) => key !== "q")) return null;
    return { metadata: await searchPageMetadata(), body: <SearchArticle text={Promise.resolve(searchText(url.searchParams.getAll("q")))} /> };
  },
};
