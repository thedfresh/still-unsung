import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { listPublicShowAddresses } from "@/lib/data/public/show";
import { listPublicWorkAddresses } from "@/lib/data/public/work";
import { publicHref } from "@/lib/record-links";
import { showViewHref } from "@/lib/shows/show-views";
import { siteOriginFromHeaders } from "@/lib/site-url";

/**
 * The sitemap: the home page, the song list, the page of every public song (HSA-252) and the plain
 * address of every public show, never a `?view=`
 * address (user, 2026-12-01). It reads at request time: the build has no database
 * (docs/CONVENTIONS.md, section 5).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = siteOriginFromHeaders(await headers());
  const [shows, works] = await Promise.all([listPublicShowAddresses(), listPublicWorkAddresses()]);
  return [
    { url: `${origin}/` },
    { url: `${origin}/songs` },
    ...works.map((work) => ({ url: `${origin}${publicHref("Work", work.slug)}`, lastModified: work.updatedAt })),
    ...shows.map((show) => ({ url: `${origin}${showViewHref(show.slug, "show")}`, lastModified: show.updatedAt })),
  ];
}
