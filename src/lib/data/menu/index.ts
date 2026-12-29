import { cache } from "react";
import { getPrisma } from "@/lib/db";
import { pathFor } from "@/lib/data/addresses/paths";
import { visibleWhere } from "@/lib/data/visibility";
import { EXPLORE_PATH, MAIN_NAV } from "@/lib/site-config";

/** The list pages, in the order of the reads in `pagesWithContent`: shows, songs, places, bands. */
export const LIST_PATHS = ["/shows", "/songs", "/places", "/bands"] as const;

/** A public guide page that has a body: the only kind a menu or the sitemap may list. */
export interface GuideWithContent {
  slug: string;
  path: string;
  updatedAt: Date;
}

export interface PagesWithContent {
  /** The paths of the pages that have real content: the home page, Explore, each list with a public record, each public guide page with a body. */
  paths: ReadonlySet<string>;
  guides: readonly GuideWithContent[];
}

/**
 * The one check for "this page has real content" (HSA-43). The main menu and the
 * sitemap both read it, so they never disagree.
 *
 * - A list page (shows, songs, places, bands) counts when it has at least one public record.
 * - A guide page counts when it is public and has a body. `/about` and `/credits` are guide pages.
 *
 * It reads a few cheap rows through `visibleWhere`, once per request (React `cache`). An empty page
 * is not linked; only the fixed placeholders in `resolve.ts` answer a 302 to the home page.
 */
export const pagesWithContent = cache(async (): Promise<PagesWithContent> => {
  const db = getPrisma();
  const first = { select: { id: true } } as const;
  const [show, work, place, band, pages] = await Promise.all([
    db.show.findFirst({ where: visibleWhere("show"), ...first }),
    db.work.findFirst({ where: visibleWhere("work"), ...first }),
    db.place.findFirst({ where: visibleWhere("place"), ...first }),
    db.band.findFirst({ where: visibleWhere("band"), ...first }),
    db.guidePage.findMany({ where: visibleWhere("guidePage"), select: { slug: true, body: true, updatedAt: true }, orderBy: { slug: "asc" } }),
  ]);
  // Explore always has its cards (Hunter on tape, Recent updates, Shows that weren't), so it always counts (HSA-667).
  const paths = new Set<string>(["/", EXPLORE_PATH]);
  [show, work, place, band].forEach((record, index) => {
    if (record) paths.add(LIST_PATHS[index]);
  });
  const guides: GuideWithContent[] = [];
  for (const page of pages) {
    const path = page.body.trim() ? pathFor("GuidePage", page.slug) : null;
    if (!path) continue;
    paths.add(path);
    guides.push({ slug: page.slug, path, updatedAt: page.updatedAt });
  }
  return { paths, guides };
});

/** The list pages that have a public record. */
export function listPathsWithContent(present: PagesWithContent): string[] {
  return LIST_PATHS.filter((path) => present.paths.has(path));
}

/** The items of a navigation list whose page has real content, in the list's order. */
export function linkedItems<T extends { href: string }>(items: readonly T[], present: PagesWithContent): T[] {
  return items.filter((item) => present.paths.has(item.href));
}

/** The main menu: `MAIN_NAV` (labels and order) cut to the pages that have real content. */
export async function mainNavItems(): Promise<{ href: string; label: string }[]> {
  return linkedItems(MAIN_NAV, await pagesWithContent());
}
