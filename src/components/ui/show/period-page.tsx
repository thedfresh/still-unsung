import type { Metadata } from "next";
import { headers } from "next/headers";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { island } from "@/components/ui/island";
import { SHOWS_LEFT_OUT } from "@/components/ui/list/list-view";
import { FilteredPeriod } from "@/components/ui/show/filtered-period";
import { ShowTimeline, timelineGroups } from "@/components/ui/show/show-timeline";
import { bandThemeClass } from "@/lib/band-theme";
import { listPeriodShows } from "@/lib/data/public/show-list";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { isPlainList } from "@/lib/lists/address";
import type { SearchParams } from "@/lib/lists/query";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { periodPath, periodSteps, periodWords, type Period } from "@/lib/shows/period";
import { packFlags } from "@/lib/shows/show-filters";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { parseShowListQuery } from "@/lib/validation/show-list";

// The year, month and day page, as one module that both servers draw (HSA-603): the Next.js route
// (`src/app/(public)/years/[period]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server finds the period; everything after that is here.

/** The class of the page's outer `<article>`: the Hunter band's theme, in the site column. */
export const PERIOD_ARTICLE_CLASS = `${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`;

/**
 * The page's metadata. A year page is indexed and is in the sitemap. A month or day list is
 * `noindex, follow` and stays out of the sitemap: it repeats the year page. An address with a
 * filter is not indexed; its canonical link is the plain page.
 */
export async function periodPageMetadata(period: Period, params: SearchParams): Promise<Metadata> {
  const isYear = period.from.month === null;
  return pageMetadata({
    title: `Shows in ${periodWords(period)} – ${SITE_NAME}`,
    description: `Every show the archive records in ${periodWords(period)}, in date order, with its setlist.`,
    path: periodPath(period),
    index: isYear && isPlainList(SHOWS_LIST, parseShowListQuery(params)),
  });
}

/** The pill row, the page's one island: the cards stay server HTML after it (HSA-606). */
const PillRow = island("filtered-period", FilteredPeriod);

/** A page before or after, as the pill row's ‹ › name it. */
function linkOf(period: Period | null) {
  return period ? { path: periodPath(period), words: periodWords(period) } : null;
}

/**
 * The page body of one period, with its read: the breadcrumb JSON-LD, the heading, the count, and
 * the pill row (HSA-594) over the full cards. Its Years pill reads the period, with ‹ › to the
 * pages before and after; the other pills filter the cards in the browser. An old `?page=`
 * address shows the whole list: the list has no pages (HSA-557).
 */
export async function PeriodBody({ period }: { period: Period }) {
  const [list, requestHeaders] = await Promise.all([listPeriodShows(period), headers()]);
  const words = periodWords(period);
  const origin = siteOriginFromHeaders(requestHeaders);
  const path = periodPath(period);
  const crumbs = breadcrumbJsonLd([
    { name: "Shows", url: `${origin}/shows` },
    { name: words, url: `${origin}${path}` },
  ]);
  const total = list.cards.length;
  const count = total === 1 ? "one show" : `${total} shows`;
  const steps = periodSteps(period, list.years);
  const groups = timelineGroups(list.cards).map((group) => ({ key: group.key, ids: group.cards.map((card) => card.id) }));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <Breadcrumbs steps={[{ name: "Shows", path: "/shows" }]} current={words} />
      <h1 className="font-display text-title font-semibold text-ink">Shows in {words}</h1>
      <p className="text-body">
        {total === 0 ? `The archive records no show in ${words}.` : `The archive records ${count} in ${words}.`} {SHOWS_LEFT_OUT}
      </p>
      <PillRow
        base={{ path, words, year: period.from.year, before: linkOf(steps.before), after: linkOf(steps.after), flags: packFlags(list.flags), every: packFlags(list.every), span: list.span, groups }}
      />
      <ShowTimeline cards={list.cards} />
    </>
  );
}
