import { PERIOD_ARTICLE_CLASS, PeriodBody, periodPageMetadata } from "@/components/ui/show/period-page";
import { resolve } from "@/lib/data/addresses";
import { paramsOf } from "@/lib/lists/query";
import { isSingle, parsePeriod, periodText } from "@/lib/shows/period";
import type { PageRoute } from "@/public-server/pages";

/**
 * The year, month and day pages (HSA-603): `/shows/1978`, `/shows/1978-05`, `/shows/1978-05-13`,
 * drawn by `PeriodBody` as the Next.js route draws it. The page is drawn only when `resolve` gives
 * the period, as `src/proxy.ts` asks it: a show slug, an old slug's 301, a 410 and a 404 go to
 * Next.js. A slug that is not one period's own text reads nothing here.
 */
export const PERIOD_ROUTE: PageRoute = {
  pattern: /^\/shows\/([^/]+)$/,
  async load(match, url) {
    const period = parsePeriod(match[1]);
    if (!period || !isSingle(period) || periodText(period) !== match[1]) return null;
    const answer = await resolve(match[0]);
    if (answer.type !== "range") return null;
    return {
      metadata: await periodPageMetadata(answer.period, paramsOf(url.searchParams)),
      body: (
        <article className={PERIOD_ARTICLE_CLASS}>
          <PeriodBody period={answer.period} />
        </article>
      ),
    };
  },
};
