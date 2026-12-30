import type { Metadata } from "next";
import { StreamedArticle } from "@/components/ui/page-loading";
import { SONGS_ARTICLE_CLASS, SongList, songsPageMetadata } from "@/components/ui/song/songs-page";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";

/** The song list's metadata (`songsPageMetadata`): a search or a filter is not indexed. */
export async function generateMetadata({ searchParams }: PageProps<"/songs">): Promise<Metadata> {
  return songsPageMetadata(parseQuery(songListParamsSchema, await searchParams));
}

/** The list reads at request time: it reads the query string, and the build has no database. */
async function SongListOfQuery({ searchParams }: Pick<PageProps<"/songs">, "searchParams">) {
  return <SongList query={parseQuery(songListParamsSchema, await searchParams)} />;
}

/** The song list (A3.1, HSA-252). The page itself is in `songs-page`, which the plain public server draws too (HSA-609). */
export default function SongsRoute({ searchParams }: PageProps<"/songs">) {
  return (
    <StreamedArticle className={SONGS_ARTICLE_CLASS}>
      <SongListOfQuery searchParams={searchParams} />
    </StreamedArticle>
  );
}
