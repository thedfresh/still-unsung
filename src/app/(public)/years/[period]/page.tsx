import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { BandChips } from "@/components/ui/show/band-chips";
import { ShowTimeline } from "@/components/ui/show/show-timeline";
import { YearStrip } from "@/components/ui/show/year-strip";
import { Pager } from "@/components/ui/list/pager";
import { SMALL_LINK } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicShowIndex, listPublicShows } from "@/lib/data/public/show-list";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { isSingle, parsePeriod, periodPath, periodText, periodWords, stepPeriod, yearPeriod, type Period } from "@/lib/shows/period";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { listHref, type ListAddress } from "@/lib/lists/address";
import { parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";

/**
 * A year, month or day list (P3, HSA-306), at `/shows/1978`, `/shows/1978-07` or `/shows/1978-07-15`.
 * `src/proxy.ts` rewrites those addresses to this route, after `resolve` finds no show with that
 * slug. It sends the old `/1978` and `/years/1978` to the new address, and gives a path that is
 * not a real period a 404 before the page renders.
 *
 * A year page is indexed and is in the sitemap. A month or day list is `noindex, follow` and stays
 * out of the sitemap: it repeats the year page. A view with a band group chosen is not indexed.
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
  return {
    title: `Shows in ${periodWords(period)} – ${SITE_NAME}`,
    description: `Every show the archive records in ${periodWords(period)}, in date order, with its setlist.`,
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}${periodPath(period)}` },
    ...(isYear && query.band.length === 0 ? {} : { robots: { index: false, follow: true } }),
  };
}

function Steps({ period, query }: { period: Period; query: ShowListQuery }) {
  const before = stepPeriod(period, -1);
  const after = stepPeriod(period, 1);
  if (!before && !after) return null;
  const href = (step: Period) => listHref(addressOf(step), { band: query.band });
  return (
    <nav aria-label="Next and previous period" className="flex flex-wrap gap-4 text-small">
      {before && (
        <Link href={href(before)} rel="prev" className={SMALL_LINK}>
          ‹ {periodWords(before)}
        </Link>
      )}
      {after && (
        <Link href={href(after)} rel="next" className={SMALL_LINK}>
          {periodWords(after)} ›
        </Link>
      )}
    </nav>
  );
}

/** The address of a period's list: the path, the chosen band groups and the page. */
function addressOf(period: Period): ListAddress<{ band: readonly string[]; page: number }> {
  return { path: periodPath(period), defaults: { band: [], page: 1 }, filters: ["band"] };
}

async function PeriodPage({ params, searchParams }: Pick<PageProps<"/years/[period]">, "params" | "searchParams">) {
  const [period, requestHeaders, rawQuery] = await Promise.all([periodOf(params), headers(), searchParams]);
  if (!period) notFound();
  const chosen = parseShowListQuery(rawQuery);
  const query = { ...PLAIN_SHOW_LIST, date: periodText(period), band: chosen.band, page: chosen.page };
  // Two reads side by side: the period's cards, and every year with its count for the strip.
  const [list, index] = await Promise.all([listPublicShows(query), listPublicShowIndex({ band: query.band })]);
  const words = periodWords(period);
  const origin = siteOriginFromHeaders(requestHeaders);
  const path = periodPath(period);
  const crumbs = breadcrumbJsonLd([
    { name: "Shows", url: `${origin}/shows` },
    { name: words, url: `${origin}${path}` },
  ]);
  const count = list.total === 1 ? "one show" : `${list.total} shows`;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <Breadcrumbs steps={[{ name: "Shows", path: "/shows" }]} current={words} />
      <h1 className="font-display text-title font-semibold text-ink">Shows in {words}</h1>
      <p className="text-body">
        {list.total === 0 ? `The archive records no show in ${words}.` : `The archive records ${count} in ${words}.`} Spurious, canceled and studio
        shows, and shows Hunter did not play, are not counted. The counts are provisional: some counting rules are still open.
      </p>
      <YearStrip
        years={index.years}
        current={period.from.year}
        currentIsPage={period.from.month === null}
        href={(year) => listHref(addressOf(yearPeriod(year)), { band: query.band })}
      />
      <Steps period={period} query={query} />
      <BandChips chips={list.chips} allCount={list.allBands} path={path} />
      <ShowTimeline cards={list.cards} />
      <Pager page={list.page} pages={list.pages} href={(n) => listHref(addressOf(period), { band: query.band, page: n })} label="Pages of shows" />
    </>
  );
}

export default function PeriodRoute({ params, searchParams }: PageProps<"/years/[period]">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <Suspense fallback={<p>Loading…</p>}>
        <PeriodPage params={params} searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
