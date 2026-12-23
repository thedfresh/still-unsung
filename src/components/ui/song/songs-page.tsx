import type { Metadata } from "next";
import { headers } from "next/headers";
import { SongListView } from "@/components/ui/song/song-list-view";
import { PAGE_TITLE } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { SONG_LIST_WORDS } from "@/lib/data/wording";
import { jsonLdText, songListJsonLd } from "@/lib/json-ld";
import { isPlainList } from "@/lib/lists/address";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import type { SongListQuery } from "@/lib/validation/song-list";
import { SONGS_LIST } from "@/lib/works/song-list";

// The song list page, as one module that both servers draw (HSA-609): the Next.js route
// (`src/app/(public)/songs/page.tsx`) and the plain public server (`src/public-server/`). Each
// server reads the query; everything after that is here.

/** The class of the page's `<article>`. */
export const SONGS_ARTICLE_CLASS = `${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`;

/**
 * The song list's metadata (A3.1, HSA-252). Every view carries a canonical link to the plain
 * `/songs`. A search or a filter is not indexed (SEO rules: "List and browse pages").
 */
export function songsPageMetadata(query: SongListQuery): Promise<Metadata> {
  return pageMetadata({
    title: `Songs – ${SITE_NAME}`,
    description: SONG_LIST_WORDS.description,
    path: SONGS_LIST.path,
    index: isPlainList(SONGS_LIST, query),
  });
}

/** The page's heading and its first line, above the list. */
export function SongsHeader() {
  return (
    <>
      <h1 className={PAGE_TITLE}>Songs</h1>
      <p className="text-body">Every song and instrumental Hunter performed. A song counts once per show; fragments and teases do not count.</p>
    </>
  );
}

/**
 * The list, read at request time. The server applies only the filters that pick a name ("Sung
 * by", "Played with"); the browser applies the search, the tab and the sort to the
 * whole list (HSA-443).
 */
export async function SongList({ query }: { query: SongListQuery }) {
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
