import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { island } from "@/components/ui/island";
import { StreamedArticle } from "@/components/ui/page-loading";
import { PageHero } from "@/components/ui/record/page-hero";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { SearchBox, type SearchBoxProps } from "@/components/ui/search-box";
import { foundSomething, SearchResults } from "@/components/ui/search/search-results";
import { bandThemeClass } from "@/lib/band-theme";
import { find, type Found } from "@/lib/data/search";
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

/** The box (which records the search) and the results of a search that has text. */
function ResultsFor({ searched, found }: { searched: string; found: Found }) {
  return (
    <>
      <AgainBox key={searched} name="Search again" initial={searched} result={foundSomething(found) ? "found" : "none"} />
      <SearchResults text={searched} found={found} />
    </>
  );
}

/**
 * The tinted header (HSA-670), the record pages' own part (`PageHero`), then the box and the
 * results in the page column. With a search, the searched words are the title, under the
 * breadcrumb "Search"; with none, the title is "Search".
 */
async function Results({ text }: { text: Promise<string> }) {
  const searched = await text;
  const empty = searched.trim() === "";
  return (
    <>
      <PageHero theme={THEME} name={empty ? "Search" : searched} top={empty ? undefined : <Breadcrumbs steps={[]} current="Search" tinted />} />
      <div className={`${PAGE_COLUMN} flex flex-col gap-4 py-6`}>
        {empty ? (
          <>
            <AgainBox key={searched} name="Search again" initial={searched} />
            <p className="text-body">Type part of a name, or a date such as 1978-07-15, 7/15/78 or July 15 1978.</p>
          </>
        ) : (
          <ResultsFor searched={searched} found={await find(searched)} />
        )}
      </div>
    </>
  );
}

/** The results page's body: the header, the box with the searched text, and the results. */
export function SearchArticle({ text }: { text: Promise<string> }) {
  return (
    <StreamedArticle className={`${THEME} w-full`}>
      <Results text={text} />
    </StreamedArticle>
  );
}
