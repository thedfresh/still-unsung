import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ShowListForm, ShowListView } from "@/components/ui/show/show-list-view";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicShows } from "@/lib/data/public/show-list";
import { isPlainList } from "@/lib/lists/address";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { parseShowListQuery } from "@/lib/validation/show-list";

/**
 * The show list (A2.1 to A2.7, HSA-251). Every view carries a canonical link to the plain
 * `/shows`. A filtered list is not indexed (SEO rules: "List and browse pages"). A typed year or
 * date with no other filter goes to its own page; `src/proxy.ts` sends that redirect.
 */
export async function generateMetadata({ searchParams }: PageProps<"/shows">): Promise<Metadata> {
  const query = parseShowListQuery(await searchParams);
  return {
    title: `Shows – ${SITE_NAME}`,
    description: "Every show in the archive in date order, with its setlist. Filter by band, date, place, person or song.",
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/shows` },
    ...(isPlainList(SHOWS_LIST, query) ? {} : { robots: { index: false, follow: true } }),
  };
}

/** The list reads at request time: it reads the query string, and the build has no database. */
async function ShowList({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = parseShowListQuery(await searchParams);
  const list = await listPublicShows(query);
  return (
    <>
      <ShowListForm query={query} list={list} />
      <ShowListView query={query} list={list} />
    </>
  );
}

export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Shows</h1>
      <p className="text-body">
        Every show in the archive, in date order, with its songs. A song shows once per run of joined songs, and again if it is played again later; fragments are named after the songs.
        &ldquo;›&rdquo; marks a song that runs into the next one.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <ShowList searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
