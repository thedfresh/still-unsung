import type { Metadata } from "next";
import { showListHeading } from "@/components/ui/list/list-facts";
import { ListTop } from "@/components/ui/list/list-hero";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { EmptyCrumbs } from "@/components/ui/record/page-hero";
import { ShowCards, SHOWS_ARTICLE_CLASS, ShowsShellHeader, showsPageMetadata } from "@/components/ui/show/shows-page";
import { Resolved, StreamedArticle, StreamedPart } from "@/components/ui/page-loading";
import { listShowCards, readShowListQuery, showListLinks } from "@/lib/data/public/show-list";
import { listHeadingName } from "@/lib/shows/list-title";
import { browserFilterOf, NO_BROWSER_FILTER } from "@/lib/shows/show-filters";

/**
 * The shows page (HSA-306, HSA-593, HSA-674): the pill row over the shows as rows with their
 * setlists, by year, each year linking to its year page. The filters of the address combine: the
 * server loads the shows that a band or player, a place and a song leave (`listShowCards`), and the
 * pills filter those in the browser. Search engines should land on the show pages; this page and
 * the year pages are indexed hubs. Only the plain page is indexed (`showsPageMetadata`). A typed
 * year, month or date with no other filter goes to its own page; `src/proxy.ts` sends that redirect.
 * The plain public server draws the same page (`src/public-server/shows-route.tsx`).
 */
export async function generateMetadata({ searchParams }: PageProps<"/shows">): Promise<Metadata> {
  const query = await readShowListQuery(await searchParams);
  // A date in the query is the same view as its date address (HSA-631): the head names it.
  return showsPageMetadata(query, browserFilterOf(query).dates, await showListLinks(query));
}

/**
 * The page reads at request time: it reads the query string, and the build has no database. The
 * header and its title "Shows" are in the shell (HSA-670); the title under a filter, its breadcrumb
 * and the key facts stream inside the header, by the list's rule (`showListHeading`). The header
 * and the list share one read.
 */
export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  const query = searchParams.then((params) => readShowListQuery(params));
  const list = query.then((one) => listShowCards(one));
  const heading = Promise.all([query, list]).then(([one, { flags, links }]) => showListHeading(flags, browserFilterOf(one), links));
  const hero = (
    <ShowsShellHeader
      title={<StreamedPart value={heading} render={(one) => one.name} fallback={listHeadingName(NO_BROWSER_FILTER)} />}
      top={<StreamedPart value={heading} render={(one) => <ListTop heading={one} />} fallback={<EmptyCrumbs />} />}
      facts={<StreamedPart value={heading} render={(one) => <FactTiles tiles={one.tiles} />} />}
    />
  );
  return (
    <StreamedArticle className={SHOWS_ARTICLE_CLASS} hero={hero}>
      <Resolved value={Promise.all([list, heading])} render={([one, { theme }]) => <ShowCards list={one} theme={theme} />} />
    </StreamedArticle>
  );
}
