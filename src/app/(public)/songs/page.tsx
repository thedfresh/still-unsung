import type { Metadata } from "next";
import { Resolved, StreamedArticle, StreamedPart } from "@/components/ui/page-loading";
import { readSongPage, SONGS_ARTICLE_CLASS, SongFacts, SongListBody, SongsHeader, songsPageMetadata } from "@/components/ui/song/songs-page";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";

/** The song list's metadata (`songsPageMetadata`): a search or a filter is not indexed. */
export async function generateMetadata({ searchParams }: PageProps<"/songs">): Promise<Metadata> {
  return songsPageMetadata(parseQuery(songListParamsSchema, await searchParams));
}

/**
 * The song list (A3.1, HSA-252). The page itself is in `songs-page`, which the plain public server
 * draws too (HSA-609). The list reads at request time: it reads the query string, and the build has
 * no database. The header and its title are in the shell (HSA-670); its key facts and the list
 * stream, from one read.
 */
export default function SongsRoute({ searchParams }: PageProps<"/songs">) {
  const data = searchParams.then((params) => readSongPage(parseQuery(songListParamsSchema, params)));
  return (
    <StreamedArticle className={SONGS_ARTICLE_CLASS} hero={<SongsHeader facts={<StreamedPart value={data} render={(one) => <SongFacts data={one} />} />} />}>
      <Resolved value={data} render={(one) => <SongListBody data={one} />} />
    </StreamedArticle>
  );
}
