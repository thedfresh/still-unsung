import type { Metadata } from "next";
import { UpdatesArticle, updatesMetadata } from "@/components/ui/text-pages/updates-page";
import { updatesViewOf } from "@/lib/updates/updates-view";

/** The page's metadata: the view the address asks for (`updatesViewOf`). */
export async function generateMetadata({ searchParams }: PageProps<"/updates">): Promise<Metadata> {
  return updatesMetadata(updatesViewOf(await searchParams));
}

/** Recent updates (HSA-655). The page itself is in `updates-page`, which the plain public server draws too. */
export default function UpdatesPage({ searchParams }: PageProps<"/updates">) {
  return <UpdatesArticle view={searchParams.then(updatesViewOf)} />;
}
