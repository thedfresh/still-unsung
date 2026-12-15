import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { SongListView } from "@/components/ui/song/song-list-view";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { SONG_LIST_WORDS } from "@/lib/data/wording";
import { bandThemeClass } from "@/lib/band-theme";
import { jsonLdText, songListJsonLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { isPlainList } from "@/lib/lists/address";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { SONGS_LIST } from "@/lib/works/song-list";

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

/**
 * The list reads at request time: it reads the query string, and the build has no database. The
 * server applies only the filters that look a name up ("Who sang it", "Performed by or with"); the
 * browser applies the search, the tab and the sort to the whole list (HSA-443).
 */
async function SongList({ searchParams }: Pick<PageProps<"/songs">, "searchParams">) {
  const query = parseQuery(songListParamsSchema, await searchParams);
  const [list, requestHeaders] = await Promise.all([listPublicSongs({ ...query, q: "", wrote: "" }), headers()]);
  // The songs this page lists, as an ItemList (SEO rules, HSA-397), in title order. Only the plain
  // list carries it: a search or a filter is not indexed.
  const origin = siteOriginFromHeaders(requestHeaders);
  const songs = isPlainList(SONGS_LIST, query) ? songListJsonLd(list.rows.filter((row) => row.plays > 0), origin) : null;
  return (
    <>
      {songs && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(songs) }} />}
      <SongListView list={list} />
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
