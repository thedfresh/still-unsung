import type { Metadata } from "next";
import { TapesWantedArticle, tapesWantedMetadata } from "@/components/ui/text-pages/tapes-wanted-page";
import { tapesListOf } from "@/lib/shows/tapes-wanted";

/** The page's metadata: the list the address asks for (`tapesListOf`). */
export async function generateMetadata({ searchParams }: PageProps<"/tapes-wanted">): Promise<Metadata> {
  return tapesWantedMetadata(tapesListOf(await searchParams));
}

/** Tapes we're looking for (HSA-627). The page itself is in `tapes-wanted-page`, which the plain public server draws too. */
export default function TapesWantedPage({ searchParams }: PageProps<"/tapes-wanted">) {
  return <TapesWantedArticle list={searchParams.then(tapesListOf)} />;
}
