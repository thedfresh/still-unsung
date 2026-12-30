import { listHref } from "@/lib/lists/address";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { browserFilterOf, listHeadingName, NO_BROWSER_FILTER, packFlags, withBrowserFilter } from "@/lib/shows/show-filters";
import type { Metadata } from "next";
import { showListHeading, type ListHeading } from "@/components/ui/list/list-facts";
import { ListTop } from "@/components/ui/list/list-hero";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { EmptyCrumbs } from "@/components/ui/record/page-hero";
import { FilteredShows } from "@/components/ui/show/filtered-shows";
import { ShowListMatches } from "@/components/ui/show/show-list-view";
import { SHOWS_ARTICLE_CLASS, ShowsColumn, ShowsShellHeader, showsPageMetadata } from "@/components/ui/show/shows-page";
import { Resolved, StreamedArticle, StreamedPart } from "@/components/ui/page-loading";
import { listShowsForBrowser, listPublicShowYears } from "@/lib/data/public/show-list";
import type { BrowserShowList } from "@/lib/data/public/show-list-types";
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

/** The page's data: the address's query and the shows it loads. */
interface ShowsData {
  query: ShowListQuery;
  list: BrowserShowList;
}

/** The pill row and its list, under the header. */
function ShowsBody({ data: { query, list } }: { data: ShowsData }) {
  return (
    <ShowsColumn>
      <ShowListMatches list={list} />
      <FilteredShows base={{ query, rows: list.rows, flags: packFlags(list.flags), span: list.span }} />
    </ShowsColumn>
  );
}

/** The top row of the header: "Shows" before a date's title and a single period's ‹ › steps (`ListTop`), else the empty row every title starts under. */
function HeaderCrumbs({ heading }: { heading: ListHeading }) {
  return <ListTop heading={heading} />;
}

/**
 * The page reads at request time: it reads the query string, and the build has no database. The
 * header and its title "Shows" are in the shell (HSA-670); a date's title, its breadcrumb and the
 * key facts stream inside the header, by the list's rule (`showListHeading`). The header and the
 * list share one read.
 */
export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  const query = searchParams.then(readQuery);
  const data = query.then(async (one): Promise<ShowsData> => ({ query: one, list: await listShowsForBrowser(one) }));
  const heading = data.then(({ query: one, list }) => showListHeading(list.flags, list.span, browserFilterOf(one), (next) => listHref(SHOWS_LIST, withBrowserFilter(one, next))));
  const hero = (
    <ShowsShellHeader
      title={<StreamedPart value={query} render={(one) => listHeadingName(browserFilterOf(one))} fallback={listHeadingName(NO_BROWSER_FILTER)} />}
      top={<StreamedPart value={heading} render={(one) => <HeaderCrumbs heading={one} />} fallback={<EmptyCrumbs />} />}
      facts={<StreamedPart value={heading} render={(one) => <FactTiles tiles={one.tiles} />} />}
    />
  );
  return (
    <StreamedArticle className={SHOWS_ARTICLE_CLASS} hero={hero}>
      <Resolved value={data} render={(one) => <ShowsBody data={one} />} />
    </StreamedArticle>
  );
}
