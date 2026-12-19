import { packFlags } from "@/lib/shows/show-filters";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FilteredShows } from "@/components/ui/show/filtered-shows";
import { ShowListMatches } from "@/components/ui/show/show-list-view";
import { bandThemeClass } from "@/lib/band-theme";
import { listShowsForBrowser, listPublicShowYears } from "@/lib/data/public/show-list";
import { isPlainList } from "@/lib/lists/address";
import type { SearchParams } from "@/lib/lists/query";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import { hasYearBoxes, parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";

/**
 * The shows page (HSA-306, HSA-593): the pill row over every public show as slim rows by year,
 * each year linking to its year page, where the full setlists are. The pills filter the rows in
 * the browser. Search engines should land on the show pages; this page and the year pages are
 * indexed hubs, and this page links to every show and every year page.
 * Only the plain page is indexed; its canonical link is `/shows`. A filtered view is not indexed
 * (SEO rules, "List and browse pages"). A typed year, month or date with no other filter goes to
 * its own page; `src/proxy.ts` sends that redirect.
 */
export async function generateMetadata({ searchParams }: PageProps<"/shows">): Promise<Metadata> {
  const query = parseShowListQuery(await searchParams);
  return pageMetadata({
    title: `Shows – ${SITE_NAME}`,
    description: "Find any show in the archive by years, band, kind of show, recording or setlist. Each show's page has its setlist, notes and recordings.",
    path: "/shows",
    index: isPlainList(SHOWS_LIST, query) && query.page === 1,
  });
}

/**
 * The query of the address. The Years boxes of an old form's address (`from`, `to`) need
 * the first and last year of the list, so only then are the years read first.
 */
async function readQuery(params: SearchParams): Promise<ShowListQuery> {
  if (!hasYearBoxes(params)) return parseShowListQuery(params);
  const years = await listPublicShowYears();
  return parseShowListQuery(params, years.length > 0 ? { first: years[0], last: years[years.length - 1] } : undefined);
}

/** The pill row and its list. It reads at request time: it reads the query string, and the build has no database. */
async function ShowsBody({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = await readQuery(await searchParams);
  const list = await listShowsForBrowser(query);
  return (
    <>
      <ShowListMatches list={list} />
      <FilteredShows base={{ query, rows: list.rows, flags: packFlags(list.flags), span: list.span }} />
    </>
  );
}

export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <header className="flex flex-col gap-1">
        <h1 className="text-section font-semibold text-ink">Shows</h1>
        <p className="text-body">Every show Robert Hunter is known to have played. Each show&apos;s page has its setlist, notes and recordings.</p>
      </header>
      <Suspense fallback={<p>Loading…</p>}>
        <ShowsBody searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
