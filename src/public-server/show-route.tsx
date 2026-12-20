import { ShowArticle, showPageMetadata } from "@/components/ui/show/show-page";
import { getPublicShow } from "@/lib/data/public/show";
import type { ShowView } from "@/lib/shows/show-views";
import type { PageRoute } from "@/public-server/pages";

/**
 * The view the plain server draws for a show page's query: the Complete view with no `view`, the
 * Verbose view with one `view=verbose`. Null for anything else (`?view=sources`, an old or unknown
 * name, two views): Next.js answers it, with its 301 for an old name and its session check for
 * the Sources view.
 */
export function plainShowView(query: URLSearchParams): ShowView | null {
  const asked = query.getAll("view");
  if (asked.length === 0) return "complete";
  return asked.length === 1 && asked[0] === "verbose" ? "verbose" : null;
}

/**
 * The show page (HSA-605): `/shows/<slug>` in the Complete and the Verbose view, drawn by
 * `ShowArticle` as the Next.js route draws it. A slug with no public show goes to Next.js, so
 * `src/proxy.ts` answers it: a year or a day page, a 301 from an old slug, a 410, a 404.
 */
export const SHOW_ROUTE: PageRoute = {
  pattern: /^\/shows\/([^/]+)$/,
  async load(match, url) {
    const view = plainShowView(url.searchParams);
    if (!view) return null;
    const show = await getPublicShow(match[1]);
    if (!show) return null;
    return { metadata: await showPageMetadata(show), body: <ShowArticle show={show} view={view} /> };
  },
};
