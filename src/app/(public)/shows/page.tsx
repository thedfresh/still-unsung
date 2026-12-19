import type { Metadata } from "next";
import { Suspense } from "react";
import { ShowFilterBar } from "@/components/ui/show/show-filter-bar";
import { ShowListMatches } from "@/components/ui/show/show-list-view";
import { browserFilterOf, shownIds } from "@/lib/shows/show-filters";
import { ShowTimeline } from "@/components/ui/show/show-timeline";
import { bandThemeClass } from "@/lib/band-theme";
import { listShowsForBrowser, listPublicShowYears } from "@/lib/data/public/show-list";
import { isPlainList } from "@/lib/lists/address";
import type { SearchParams } from "@/lib/lists/query";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import { hasYearBoxes, parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";

/**
 * The shows index (HSA-306, HSA-414, HSA-584): every listed show in one list in date order, with
 * no paging, under one filter bar (Years, Band, More filters) on every view. Each year keeps its
 * heading in the list; the year pages stay, for links and the sitemap.
 * Only the plain list is indexed; its canonical link is `/shows`. A filtered view is not indexed
 * (SEO rules, "List and browse pages"). A typed year, month or date with no other filter goes to
 * its own page; `src/proxy.ts` sends that redirect.
 */
export async function generateMetadata({ searchParams }: PageProps<"/shows">): Promise<Metadata> {
  const query = parseShowListQuery(await searchParams);
  return pageMetadata({
    title: `Shows – ${SITE_NAME}`,
    description: "Every show in the archive in date order, with its setlist. Filter by years, band, recording or setlist.",
    path: "/shows",
    index: isPlainList(SHOWS_LIST, query) && query.page === 1,
  });
}

/**
 * The query of the address. The Years boxes of a form sent with no JavaScript (`from`, `to`) need
 * the first and last year of the list, so only then are the years read first.
 */
async function readQuery(params: SearchParams): Promise<ShowListQuery> {
  if (!hasYearBoxes(params)) return parseShowListQuery(params);
  const years = await listPublicShowYears();
  return parseShowListQuery(params, years.length > 0 ? { first: years[0], last: years[years.length - 1] } : undefined);
}

/** The bar, the chips and the list. It reads at request time: it reads the query string, and the build has no database. */
async function ShowsBody({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = await readQuery(await searchParams);
  const list = await listShowsForBrowser(query);
  // Every show the link filters allow is on the page; those the browser filters leave out are drawn hidden (HSA-591).
  const shown = shownIds(list.flags, browserFilterOf(query));
  return (
    <>
      <ShowFilterBar base={{ query, flags: list.flags, span: list.span }} />
      <ShowListMatches list={list} />
      <ShowTimeline cards={list.cards} by="year" band={query.band} shown={shown} />
    </>
  );
}

export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Shows</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <ShowsBody searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
