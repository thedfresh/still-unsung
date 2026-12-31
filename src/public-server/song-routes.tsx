import { SongArticle, songPageMetadata } from "@/components/ui/song/song-page";
import { SONGS_ARTICLE_CLASS, SongList, songsPageMetadata } from "@/components/ui/song/songs-page";
import { getPublicWorkPage } from "@/lib/data/public/work";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import { paramsOf, parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import type { PageRoute } from "@/public-server/pages";
import { recordPageRoute } from "@/public-server/record-route";
import { RECORD_BAR_KEYS } from "@/lib/shows/record-bars";

/** The query keys the song list reads: its search, tab, sort and the two name boxes. */
const SONG_LIST_KEYS: readonly string[] = Object.keys(songListParamsSchema.shape);

/**
 * The song list on the plain server (HSA-609): `/songs`, drawn as the Next.js route draws it, for
 * every query the list reads (the server boxes too). An address with another key (`page`, a
 * tracking key) goes to Next.js.
 */
export const SONGS_ROUTE: PageRoute = {
  pattern: /^\/songs$/,
  async load(_match, url) {
    if ([...url.searchParams.keys()].some((key) => !SONG_LIST_KEYS.includes(key))) return null;
    const query = parseQuery(songListParamsSchema, paramsOf(url.searchParams));
    return {
      metadata: await songsPageMetadata(query),
      body: (
        <article className={SONGS_ARTICLE_CLASS}>
          <SongList query={query} />
        </article>
      ),
    };
  },
};

/**
 * The song page on the plain server (HSA-609): `SongArticle`, for a public song at its own address.
 * It reads the tab (`view`) and the filters of its filter row (HSA-677).
 */
export const SONG_ROUTE: PageRoute = recordPageRoute<PublicWorkPage>({
  kind: "Work",
  read: getPublicWorkPage,
  metadata: songPageMetadata,
  Page: ({ record, query }) => <SongArticle work={record} params={paramsOf(query)} />,
  reads: RECORD_BAR_KEYS,
});
