import { resolve } from "@/lib/data/addresses";
import { paramsOf } from "@/lib/lists/query";
import { withoutTracking } from "@/lib/lists/tracking";
import { listFilterOf, periodOfPath } from "@/lib/shows/show-filters";
import { parseShowListQuery } from "@/lib/validation/show-list";
import type { PageRoute } from "@/public-server/pages";
import { showListPage } from "@/public-server/stored-list";

/**
 * The date addresses (HSA-603, HSA-631): `/shows/1978`, `/shows/1978-05`, `/shows/1978-05-13`,
 * `/shows/1977-1979`, `/shows/1978-05--1978-08`. Each is the one show list, every card, with only
 * the period's shows showing (`ShowsBody`; the pill row's filter reads the path). The query's other
 * filters apply too, a song, a place, a band or a player among them (HSA-674). The page is drawn only for a period's own text that `resolve` gives as the
 * period, as `src/proxy.ts` asks it: a show slug, a redirect (`1977--1979` to `1977-1979`), a 410
 * and a 404 go to Next.js. The cards are the stored list that `/shows` uses too (HSA-632).
 */
export const PERIOD_ROUTE: PageRoute = {
  pattern: /^\/shows\/([^/]+)$/,
  async load(match, url, store) {
    if (!periodOfPath(match[0])) return null;
    const answer = await resolve(match[0]);
    if (answer.type !== "range") return null;
    // The path gives the dates: a date in the query says nothing.
    const query = { ...parseShowListQuery(paramsOf(withoutTracking(url.searchParams))), date: "" };
    return showListPage(store, query, answer.period, listFilterOf(match[0], query));
  },
};
