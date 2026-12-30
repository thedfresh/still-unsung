import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { songListTiles } from "@/components/ui/list/list-facts";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { SongListView } from "@/components/ui/song/song-list-view";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { readListedShowFacts } from "@/lib/data/public/list-facts";
import { listPublicSongs } from "@/lib/data/public/work-list";
import type { PublicSongList } from "@/lib/data/public/work-types";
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
 * row of key facts (`SongFacts`). On Next.js the header is in the shell and only the facts stream.
 * No standing line: the description is only in the metadata.
 */
export function SongsHeader({ facts }: { facts: ReactNode }) {
  return <PageHero theme={THEME} name="Songs" facts={facts} />;
}

/** What the page reads at request time: the list, the archive's show facts, and the site's origin. */
export interface SongPageData {
  query: SongListQuery;
  list: PublicSongList;
  shows: Awaited<ReturnType<typeof readListedShowFacts>>;
  origin: string;
}

/**
 * Read the page. The server applies only the filters that pick a name ("Written by", "Sung by",
 * "Band or player"); the browser applies the search and the sort to the whole list (HSA-443).
 */
export async function readSongPage(query: SongListQuery): Promise<SongPageData> {
  const [list, shows, requestHeaders] = await Promise.all([listPublicSongs({ ...query, q: "" }), readListedShowFacts(), headers()]);
  return { query, list, shows, origin: siteOriginFromHeaders(requestHeaders) };
}

/** The songs with a counted play: the list's own and its JSON-LD's. */
const playedOf = (data: SongPageData) => data.list.rows.filter((row) => row.plays > 0);

/**
 * The header's key facts: the songs with a counted play, then the archive's setlists and years.
 * With a name picked, the setlists and years are those of the picked plays (`picked`), so the
 * header never mixes a name's songs with the whole archive (HSA-673).
 */
export function SongFacts({ data }: { data: SongPageData }) {
  const { picked } = data.list;
  const facts = picked ? { ...data.shows.facts, setlists: picked.setlists } : data.shows.facts;
  return <FactTiles tiles={songListTiles(playedOf(data).length, facts, picked ? picked.span : data.shows.span)} />;
}

/** The list under the header, with its JSON-LD. */
export function SongListBody({ data }: { data: SongPageData }) {
  // The songs this page lists, as an ItemList (SEO rules, HSA-397), in title order. Only the plain
  // list carries it: a search or a filter is not indexed.
  const songs = isPlainList(SONGS_LIST, data.query) ? songListJsonLd(playedOf(data), data.origin) : null;
  return (
    <>
      {songs && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(songs) }} />}
      <div className={`${PAGE_COLUMN} flex flex-col gap-4 py-6`}>
        <SongListView list={data.list} />
      </div>
    </>
  );
}

/** The page under the article on the plain public server, which draws it whole: its header and the list. */
export async function SongList({ query }: { query: SongListQuery }) {
  const data = await readSongPage(query);
  return (
    <>
      <SongsHeader facts={<SongFacts data={data} />} />
      <SongListBody data={data} />
    </>
  );
}
