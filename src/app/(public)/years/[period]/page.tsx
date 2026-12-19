import { packFlags } from "@/lib/shows/show-filters";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { FilteredPeriod } from "@/components/ui/show/filtered-period";
import { ShowTimeline, timelineGroups } from "@/components/ui/show/show-timeline";
import { bandThemeClass } from "@/lib/band-theme";
import { listPeriodShows } from "@/lib/data/public/show-list";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { isPlainList } from "@/lib/lists/address";
import { isSingle, parsePeriod, periodPath, periodSteps, periodWords, type Period } from "@/lib/shows/period";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { SHOWS_LEFT_OUT } from "@/components/ui/list/list-view";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { parseShowListQuery } from "@/lib/validation/show-list";

/**
 * A year, month or day list (HSA-306), at `/shows/1978`, `/shows/1978-07` or `/shows/1978-07-15`.
 * `src/proxy.ts` rewrites those addresses to this route, after `resolve` finds no show with that
 * slug. It sends the old `/1978` and `/years/1978` to the new address, and gives a path that is
 * not a real period a 404 before the page renders.
 *
 * Under the heading, the pill row (HSA-594): its Years pill reads the period, with ‹ › to the pages
 * before and after; the other pills filter the full cards in the browser. A year page is indexed
 * and is in the sitemap. A month or day list is `noindex, follow` and stays out of the sitemap: it
 * repeats the year page. An address with a filter is not indexed; its canonical link is the plain page.
 */
async function periodOf(params: PageProps<"/years/[period]">["params"]): Promise<Period | null> {
  const period = parsePeriod((await params).period);
  return period && isSingle(period) ? period : null;
}

export async function generateMetadata({ params, searchParams }: PageProps<"/years/[period]">): Promise<Metadata> {
  const period = await periodOf(params);
  if (!period) return { title: "Not found" };
  const query = parseShowListQuery(await searchParams);
  const isYear = period.from.month === null;
  return pageMetadata({
    title: `Shows in ${periodWords(period)} – ${SITE_NAME}`,
    description: `Every show the archive records in ${periodWords(period)}, in date order, with its setlist.`,
    path: periodPath(period),
    index: isYear && isPlainList(SHOWS_LIST, query),
  });
}

/** A page before or after, as the pill row's ‹ › name it. */
function linkOf(period: Period | null) {
  return period ? { path: periodPath(period), words: periodWords(period) } : null;
}

async function PeriodPage({ params }: Pick<PageProps<"/years/[period]">, "params">) {
  const [period, requestHeaders] = await Promise.all([periodOf(params), headers()]);
  if (!period) notFound();
  // An old `?page=` address shows the whole list: the list has no pages (HSA-557).
  const list = await listPeriodShows(period);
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
      <FilteredPeriod
        base={{ path, words, year: period.from.year, before: linkOf(steps.before), after: linkOf(steps.after), flags: packFlags(list.flags), every: packFlags(list.every), span: list.span, groups }}
      >
        <ShowTimeline cards={list.cards} />
      </FilteredPeriod>
    </>
  );
}

export default function PeriodRoute({ params }: PageProps<"/years/[period]">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <Suspense fallback={<p>Loading…</p>}>
        <PeriodPage params={params} />
      </Suspense>
    </article>
  );
}
