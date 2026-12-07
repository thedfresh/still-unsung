import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { SongListForm, SongListView } from "@/components/ui/song/song-list-view";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { SONG_LIST_WORDS } from "@/lib/data/wording";
import { bandThemeClass } from "@/lib/band-theme";
import { jsonLdText, songListJsonLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { isPlainList } from "@/lib/lists/address";
import { firstRowNumber } from "@/lib/lists/pages";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { SONGS_LIST, SONGS_PER_PAGE } from "@/lib/works/song-list";

/**
 * The song list (A3.1, HSA-252). Every view carries a canonical link to the plain `/songs`. A
 * search or a filter is not indexed (SEO rules: "List and browse pages").
 */
export async function generateMetadata({ searchParams }: PageProps<"/songs">): Promise<Metadata> {
  const query = parseQuery(songListParamsSchema, await searchParams);
  return pageMetadata({
    title: `Songs – ${SITE_NAME}`,
    description: SONG_LIST_WORDS.description,
    path: "/songs",
    index: isPlainList(SONGS_LIST, query),
  });
}

/** The list reads at request time: it reads the query string, and the build has no database. */
async function SongList({ searchParams }: Pick<PageProps<"/songs">, "searchParams">) {
  const query = parseQuery(songListParamsSchema, await searchParams);
  const [list, requestHeaders] = await Promise.all([listPublicSongs(query), headers()]);
  // The songs this page lists, as an ItemList (SEO rules, HSA-397), numbered from the page's first
  // row. Only the plain list carries it: a search or a filter is not indexed.
  const origin = siteOriginFromHeaders(requestHeaders);
  const songs = isPlainList(SONGS_LIST, query) ? songListJsonLd(list.rows, origin, firstRowNumber(list.page, SONGS_PER_PAGE)) : null;
  return (
    <>
      {songs && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(songs) }} />}
      <SongListForm query={query} />
      <SongListView query={query} list={list} />
    </>
  );
}

export default function SongsRoute({ searchParams }: PageProps<"/songs">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Songs</h1>
      <p className="text-body">
        Every song and instrumental Hunter performed. A song counts once per show; fragments and teases do not count.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <SongList searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
