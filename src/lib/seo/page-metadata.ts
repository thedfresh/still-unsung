import type { Metadata } from "next";
import { headers } from "next/headers";
import { SHARE_IMAGE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

/** The feed's address. */
export const FEED_PATH = "/rss.xml";

/** The metadata of every page, which a page's own metadata overrides: the root layout's. */
export const ROOT_METADATA: Metadata = {
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
};

/** What a public page says about itself to search engines and to a shared link. */
export interface PageFacts {
  /** The whole `<title>`: "Songs – StillUnsung". */
  title: string;
  description: string;
  /** The canonical path of the page: "/songs", "/shows/1980-11-14-test". */
  path: string;
  /** False for a page that search engines must not index (a filtered list, a month list). It still follows the links. */
  index?: boolean;
  /** The path of the page's markdown copy (`markdownPath`): the page names it with `rel="alternate" type="text/markdown"`. */
  markdown?: string;
}

/**
 * The metadata of a public page (SEO rules, "Changes for HSA-39", item 5): the title, the
 * description, the canonical link and the link card with the archive's picture, each built from the one site origin.
 * A page that is not indexed says `noindex, follow`. Pure: the origin is given.
 */
export function metadataFor(origin: string, page: PageFacts): Metadata {
  const url = `${origin}${page.path}`;
  const { path, width, height, alt } = SHARE_IMAGE;
  const picture = `${origin}${path}`;
  return {
    title: page.title,
    description: page.description,
    // The feed's address is in every page's head, so a news reader app finds it (HSA-659).
    alternates: { canonical: url, types: { "application/rss+xml": `${origin}${FEED_PATH}`, ...(page.markdown ? { "text/markdown": `${origin}${page.markdown}` } : {}) } },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", url, title: page.title, description: page.description, images: [{ url: picture, width, height, alt }] },
    twitter: { card: "summary_large_image", title: page.title, description: page.description, images: [{ url: picture, alt }] },
    ...(page.index === false ? { robots: { index: false, follow: true } } : {}),
  };
}

/** `metadataFor` on the site origin of this request (`siteOriginFromHeaders`). */
export async function pageMetadata(page: PageFacts): Promise<Metadata> {
  return metadataFor(siteOriginFromHeaders(await headers()), page);
}
