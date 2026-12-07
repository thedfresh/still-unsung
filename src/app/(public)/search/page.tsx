import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchBox } from "@/components/ui/search-box";
import { SearchResults } from "@/components/ui/search/search-results";
import { bandThemeClass } from "@/lib/band-theme";
import { find } from "@/lib/data/search";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";

/** The results page (P18, HSA-303). It is never indexed: every address is a query. */
export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: `Search – ${SITE_NAME}`, description: "Search the archive's songs, people, bands, places, events and dates.", path: "/search", index: false });
}

async function Results({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const raw = (await searchParams).q;
  const text = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 100) ?? "";
  return (
    <>
      <SearchBox key={text} name="Search again" initial={text} />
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
