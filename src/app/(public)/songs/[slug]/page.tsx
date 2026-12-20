import { notFound } from "next/navigation";
import { recordRoute } from "@/components/ui/record/record-page";
import { SongArticle, songPageMetadata } from "@/components/ui/song/song-page";
import { getPublicWorkPage } from "@/lib/data/public/work";

type Props = PageProps<"/songs/[slug]">;

/** The metadata (`songPageMetadata`): every sort of the table carries a canonical link to the plain address. */
export async function generateMetadata({ params }: Props) {
  return songPageMetadata(await getPublicWorkPage((await params).slug));
}

/**
 * The song page (A3.2 to A3.4, HSA-252). `src/proxy.ts` gives an unknown or private slug a real
 * 404 before the page renders. The data is not cached yet (CONVENTIONS section 5). The page itself
 * is `SongArticle`, which the plain public server draws too (HSA-609).
 */
async function SongPage({ params }: Props) {
  const work = await getPublicWorkPage((await params).slug);
  if (!work) notFound();
  return <SongArticle work={work} />;
}

export default recordRoute(SongPage);
