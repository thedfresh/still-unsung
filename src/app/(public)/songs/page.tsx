import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { SongListForm, SongListView } from "@/components/ui/song/song-list-view";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { bandThemeClass } from "@/lib/band-theme";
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
  return {
    title: `Songs – ${SITE_NAME}`,
    description: "Every song in the archive, with the times played and the first and last show.",
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/songs` },
    ...(isPlainList(SONGS_LIST, query) ? {} : { robots: { index: false, follow: true } }),
  };
}

/** The list reads at request time: it reads the query string, and the build has no database. */
async function SongList({ searchParams }: Pick<PageProps<"/songs">, "searchParams">) {
  const query = parseQuery(songListParamsSchema, await searchParams);
  const list = await listPublicSongs(query);
  return (
    <>
      <SongListForm query={query} list={list} />
      <SongListView query={query} list={list} />
    </>
  );
}

export default function SongsRoute({ searchParams }: PageProps<"/songs">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Songs</h1>
      <p className="text-body">
        Every song and instrumental in the archive. A song counts once per show; fragments and teases do not count.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <SongList searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
