import { browserFilterOf, packFlags } from "@/lib/shows/show-filters";
import type { Metadata } from "next";
import { FilteredShows } from "@/components/ui/show/filtered-shows";
import { ShowListMatches } from "@/components/ui/show/show-list-view";
import { SHOWS_ARTICLE_CLASS, ShowsColumn, ShowsHeader, showsPageMetadata } from "@/components/ui/show/shows-page";
import { StreamedArticle } from "@/components/ui/page-loading";
import { listShowsForBrowser, listPublicShowYears } from "@/lib/data/public/show-list";
import type { SearchParams } from "@/lib/lists/query";
import { hasYearBoxes, parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";

/**
 * The shows page (HSA-306, HSA-593): the pill row over every public show as slim rows by year,
 * each year linking to its year page, where the full setlists are. The pills filter the rows in
 * the browser. Search engines should land on the show pages; this page and the year pages are
 * indexed hubs, and this page links to every show and every year page.
 * Only the plain page is indexed (`showsPageMetadata`). A typed year, month or date with no other
 * filter goes to its own page; `src/proxy.ts` sends that redirect. The plain public server draws
 * the same address with every show's full card (HSA-608).
 */
export async function generateMetadata({ searchParams }: PageProps<"/shows">): Promise<Metadata> {
  const query = parseShowListQuery(await searchParams);
  // A date in the query is the same view as its date address (HSA-631): the head names it.
  return showsPageMetadata(query, browserFilterOf(query).dates);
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

/**
 * The header, the pill row and its list. It reads at request time: it reads the query string, and
 * the build has no database. The header's key facts count the loaded shows, so it waits for them.
 */
async function ShowsBody({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = await readQuery(await searchParams);
  const list = await listShowsForBrowser(query);
  return (
    <>
      <ShowsHeader flags={list.flags} span={list.span} dates={browserFilterOf(query).dates} />
      <ShowsColumn>
        <ShowListMatches list={list} />
        <FilteredShows base={{ query, rows: list.rows, flags: packFlags(list.flags), span: list.span }} />
      </ShowsColumn>
    </>
  );
}

export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  return (
    <StreamedArticle className={SHOWS_ARTICLE_CLASS}>
      <ShowsBody searchParams={searchParams} />
    </StreamedArticle>
  );
}
