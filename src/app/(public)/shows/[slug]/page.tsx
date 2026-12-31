import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShowArticle, showPageMetadata } from "@/components/ui/show/show-page";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { getPublicShow } from "@/lib/data/public/show";
import { DEFAULT_SHOW_VIEW, showViewOf, type ShowView } from "@/lib/shows/show-views";
import { mayViewSources } from "@/lib/shows/sources-access";

/**
 * The metadata of every view (`showPageMetadata`). The old view names never reach the page:
 * `src/proxy.ts` answers them with a 301 (`renamedView`).
 */
export async function generateMetadata({ params }: PageProps<"/shows/[slug]">): Promise<Metadata> {
  return showPageMetadata(await getPublicShow((await params).slug));
}

/**
 * `notFound()` here shows the not-found page, but the status is already 200: with Cache
 * Components the page streams after its prerendered shell. The HTTP 404 for an unknown slug comes
 * from `src/proxy.ts`, which runs before the page renders. The data is not cached yet: nothing
 * refreshes a cache after an agent edit (docs/CONVENTIONS.md, section 5), so the page reads fresh.
 * The page itself is `ShowArticle`, which the plain public server draws too (HSA-605).
 */
async function ShowPage({ params, searchParams }: Pick<PageProps<"/shows/[slug]">, "params" | "searchParams">) {
  const show = await getPublicShow((await params).slug);
  if (!show) notFound();
  // A reader who may not see the Sources view gets the default view, with no error page (HSA-419).
  // Only this view reads the session; the other two stay the same for every reader.
  const asked = showViewOf((await searchParams).view);
  const view: ShowView = asked === "sources" && !(await mayViewSources()) ? DEFAULT_SHOW_VIEW : asked;
  return <ShowArticle show={show} view={view} />;
}

export default function ShowRoute({ params, searchParams }: PageProps<"/shows/[slug]">) {
  return (
    <Suspense fallback={<p className={`${PAGE_COLUMN} py-8`}>Loading…</p>}>
      <ShowPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
