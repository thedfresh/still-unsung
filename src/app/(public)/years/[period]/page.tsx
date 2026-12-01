import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShowCards } from "@/components/ui/show/show-card";
import { Pager } from "@/components/ui/song/performances";
import { SMALL_LINK } from "@/components/ui/song/song-sections";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicShows } from "@/lib/data/public/show-list";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { isSingle, parsePeriod, periodPath, periodText, periodWords, stepPeriod, type Period } from "@/lib/shows/period";
import { PLAIN_SHOW_LIST, showListHref } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { showsPageParamsSchema } from "@/lib/validation/people-list";
import { parseQuery } from "@/lib/validation/song-list";

/**
 * A year, month, date or range page (D1, HSA-251), at `/1978`, `/1978-05`, `/1978-05-13` or
 * `/1978--1980`. `src/proxy.ts` rewrites those addresses to this route, sends `/years/<period>` to
 * the short address, and gives a path that is not a real period a 404 before the page renders.
 */
export async function generateMetadata({ params }: PageProps<"/years/[period]">): Promise<Metadata> {
  const period = parsePeriod((await params).period);
  if (!period) return { title: "Not found" };
  return {
    title: `Shows in ${periodWords(period)} – ${SITE_NAME}`,
    description: `Every show the archive records in ${periodWords(period)}, in date order, with its setlist.`,
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}${periodPath(period)}` },
  };
}

function Steps({ period }: { period: Period }) {
  const before = stepPeriod(period, -1);
  const after = stepPeriod(period, 1);
  if (!before && !after) return null;
  return (
    <nav aria-label="Next and previous period" className="flex flex-wrap gap-4 text-small">
      {before && (
        <Link href={periodPath(before)} rel="prev" className={SMALL_LINK}>
          ‹ {periodWords(before)}
        </Link>
      )}
      {after && (
        <Link href={periodPath(after)} rel="next" className={SMALL_LINK}>
          {periodWords(after)} ›
        </Link>
      )}
    </nav>
  );
}

async function PeriodPage({ params, searchParams }: Pick<PageProps<"/years/[period]">, "params" | "searchParams">) {
  const [{ period: text }, search, requestHeaders] = await Promise.all([params, searchParams, headers()]);
  const period = parsePeriod(text);
  if (!period) notFound();
  const { page } = parseQuery(showsPageParamsSchema, search);
  const query = { ...PLAIN_SHOW_LIST, date: periodText(period) };
  const list = await listPublicShows({ ...query, page });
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
      <nav aria-label="Breadcrumb" className="text-small">
        <ol className="flex flex-wrap gap-1">
          <li>
            <Link href="/shows" className={SMALL_LINK}>
              Shows
            </Link>
            <span aria-hidden="true"> ›</span>
          </li>
          <li aria-current="page">{words}</li>
        </ol>
      </nav>
      <h1 className="text-section font-semibold text-ink">Shows in {words}</h1>
      <p className="text-body">
        {list.total === 0 ? `The archive records no show in ${words}.` : `The archive records ${count} in ${words}.`} Spurious and canceled shows and
        studio dates are not counted. The counts are provisional: some counting rules are still open.
      </p>
      <p className="text-small">
        <Link href={showListHref(query)} className={SMALL_LINK}>
          Filter these shows by band, place, person or song
        </Link>
      </p>
      <Steps period={period} />
      <ShowCards cards={list.cards} groupBy={isSingle(period) && period.from.month === null ? "month" : "year"} />
      <Pager page={list.page} pages={list.pages} href={(n) => (n > 1 ? `${path}?page=${n}` : path)} label="Pages of shows" />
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
