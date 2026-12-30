import type { Metadata } from "next";
import { headers } from "next/headers";
import { songListTiles } from "@/components/ui/list/list-facts";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { SongListView } from "@/components/ui/song/song-list-view";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { readListedShowFacts } from "@/lib/data/public/list-facts";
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

const THEME = bandThemeClass({ slug: "robert-hunter" });

/** The class of the page's `<article>`: the whole width. The tinted header spans it; the list is in the page column. */
export const SONGS_ARTICLE_CLASS = `${THEME} w-full`;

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

/**
 * The page's tinted header (HSA-670), the record pages' own part (`PageHero`): the title and one
 * row of key facts: the songs with a counted play, the archive's setlists and its years. No
 * standing line: the description is only in the metadata.
 */
function SongsHeader({ songs, shows }: { songs: number; shows: Awaited<ReturnType<typeof readListedShowFacts>> }) {
  return <PageHero theme={THEME} name="Songs" facts={<FactTiles tiles={songListTiles(songs, shows.facts, shows.span)} />} />;
}

/**
 * The page under the article: its header and the list, read at request time. The server applies
 * only the filters that pick a name ("Sung by", "Played with"); the browser applies the search,
 * the tab and the sort to the whole list (HSA-443).
 */
export async function SongList({ query }: { query: SongListQuery }) {
  const [list, shows, requestHeaders] = await Promise.all([listPublicSongs({ ...query, q: "", wrote: "" }), readListedShowFacts(), headers()]);
  const played = list.rows.filter((row) => row.plays > 0);
  // The songs this page lists, as an ItemList (SEO rules, HSA-397), in title order. Only the plain
  // list carries it: a search or a filter is not indexed.
  const origin = siteOriginFromHeaders(requestHeaders);
  const songs = isPlainList(SONGS_LIST, query) ? songListJsonLd(played, origin) : null;
  return (
    <>
      {songs && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(songs) }} />}
      <SongsHeader songs={played.length} shows={shows} />
      <div className={`${PAGE_COLUMN} flex flex-col gap-4 py-6`}>
        <SongListView list={list} />
      </div>
    </>
  );
}
