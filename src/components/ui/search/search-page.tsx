import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { island } from "@/components/ui/island";
import { StreamedArticle, StreamedPart } from "@/components/ui/page-loading";
import { EmptyCrumbs, PageHero, TitleWords } from "@/components/ui/record/page-hero";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { SearchBox, type SearchBoxProps } from "@/components/ui/search-box";
import { foundSomething, SearchResults } from "@/components/ui/search/search-results";
import { bandThemeClass } from "@/lib/band-theme";
import { find } from "@/lib/data/search";
import { foundRecords } from "@/lib/data/public/search-records";
import { bestShows, dateShows, eventShows } from "@/lib/data/public/search-shows";
import type { SearchParams } from "@/lib/lists/query";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";

// The search results page, as one module that both servers draw (HSA-613): the Next.js route
// (`src/app/(public)/search/page.tsx`) and the plain public server (`src/public-server/`). Each
// server reads the query (`searchText`); everything after that is here.

/** The "Search again" box: the header box's island on the plain public server (HSA-613). */
const AgainBox = island<SearchBoxProps>("search-box", SearchBox);

const THEME = bandThemeClass({ slug: "robert-hunter" });

/** The longest search text the page reads; the rest is cut. */
const MAX_SEARCH = 100;

/** The results page (HSA-303). It is never indexed: every address is a query. */
export function searchPageMetadata(): Promise<Metadata> {
  return pageMetadata({ title: `Search – ${SITE_NAME}`, description: "Search the archive's songs, people, bands, places, events and dates.", path: "/search", index: false });
}

/** The searched text of the address's `q`: its first value, cut to 100 characters; "" when there is none. */
export function searchText(raw: string | readonly string[] | null | undefined): string {
  const first = typeof raw === "string" || raw == null ? raw : raw[0];
  return first?.slice(0, MAX_SEARCH) ?? "";
}

/** The box (which records the search) and the results of a search that has text: the records with their totals, the events, and the shows of the best match or of the date. */
async function ResultsFor({ searched, params }: { searched: string; params: SearchParams }) {
  const found = await find(searched);
  const { groups, best } = await foundRecords(found);
  const [shows, events, date] = await Promise.all([bestShows(best, searched, params), eventShows(found.events), dateShows(found)]);
  return (
    <>
      <AgainBox key={searched} name="Search again" initial={searched} result={foundSomething(found) ? "found" : "none"} />
      <SearchResults text={searched} found={found} groups={groups} events={events} best={shows} date={date} />
    </>
  );
}

/** The box and the results, in the page column under the header. */
async function Results({ text, params }: { text: Promise<string>; params: Promise<SearchParams> }) {
  const searched = await text;
  const empty = searched.trim() === "";
  return (
    <>
      <div className={`${PAGE_COLUMN} flex flex-col py-6`}>
        {empty ? (
          <>
            <AgainBox key={searched} name="Search again" initial={searched} />
            <p className="mt-4 text-body">Type part of a name, or a date such as 1978-07-15, 7/15/78 or July 15 1978.</p>
          </>
        ) : (
          <ResultsFor searched={searched} params={await params} />
        )}
      </div>
    </>
  );
}

/** The title of a search: the searched words, or "Search" with none. */
const titleOf = (searched: string) => (searched.trim() === "" ? SEARCH_TITLE : searched);
const SEARCH_TITLE = "Search";

/**
 * The results page's body: the tinted header (HSA-670), the record pages' own part (`PageHero`),
 * then the box with the searched text and the results. With a search, the searched words are the
 * title, under the breadcrumb "Search"; with none, the title is "Search". The header is in the
 * shell on Next.js, and only the searched words stream into it, with "Search" as the fallback.
 */
export function SearchArticle({ text, params }: { text: Promise<string>; params: Promise<SearchParams> }) {
  const hero = (
    <PageHero
      theme={THEME}
      name={SEARCH_TITLE}
      title={<StreamedPart value={text} render={(searched) => <TitleWords name={titleOf(searched)} />} fallback={SEARCH_TITLE} />}
      top={<StreamedPart value={text} render={(searched) => (searched.trim() === "" ? <EmptyCrumbs /> : <Breadcrumbs steps={[]} current={SEARCH_TITLE} tinted />)} fallback={<EmptyCrumbs />} />}
    />
  );
  return (
    <StreamedArticle className={`${THEME} w-full`} hero={hero}>
      <Results text={text} params={params} />
    </StreamedArticle>
  );
}
