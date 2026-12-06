import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchResults } from "@/components/ui/search/search-results";
import { bandThemeClass } from "@/lib/band-theme";
import { find } from "@/lib/data/search";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";

/** The results page (P18, HSA-303). It is never indexed: every address is a query. */
export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: `Search – ${SITE_NAME}`, description: "Search the archive's songs, people, bands, places, events and dates.", path: "/search", index: false });
}

const CONTROL = "min-h-11 min-w-0 flex-1 rounded-control border border-line bg-paper px-3 py-2 text-ink";

async function Results({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const raw = (await searchParams).q;
  const text = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 100) ?? "";
  return (
    <>
      <form action="/search" method="get" role="search" aria-label="Search the archive" className="flex flex-col gap-1">
        <label htmlFor="search-page-q" className="text-small font-medium text-ink">
          Search songs, people, bands, places, events and dates
        </label>
        <div className="flex gap-2">
          <input id="search-page-q" type="search" name="q" defaultValue={text} maxLength={100} className={CONTROL} />
          <button type="submit" className="min-h-11 rounded-control border border-line bg-paper px-4 font-medium text-ink hover:text-gold-darker">
            Search
          </button>
        </div>
      </form>
      {text.trim() === "" ? (
        <p className="text-body">Type part of a name, or a date such as 1978-07-15, 7/15/78 or July 15 1978.</p>
      ) : (
        <SearchResults text={text} found={await find(text)} />
      )}
    </>
  );
}

export default function SearchRoute({ searchParams }: PageProps<"/search">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Search</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
