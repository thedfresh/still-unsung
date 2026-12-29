import type { Metadata } from "next";
import { TapesArticle, tapesMetadata } from "@/components/ui/text-pages/tapes-page";
import { tapesViewOf } from "@/lib/shows/tapes-wanted";

/** The page's metadata: the view the address asks for (`tapesViewOf`). */
export async function generateMetadata({ searchParams }: PageProps<"/tapes">): Promise<Metadata> {
  return tapesMetadata(tapesViewOf(await searchParams));
}

/** Hunter on tape (HSA-666). The page itself is in `tapes-page`, which the plain public server draws too. */
export default function TapesPage({ searchParams }: PageProps<"/tapes">) {
  return <TapesArticle view={searchParams.then(tapesViewOf)} />;
}
