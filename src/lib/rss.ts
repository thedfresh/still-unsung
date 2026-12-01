import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

/** Escape text for use inside an XML element or attribute. */
function xmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The site address with no trailing slash: `AUTH_URL` when set, otherwise the request's origin. */
export function siteBase(requestUrl: string, authUrl = process.env.AUTH_URL): string {
  return (authUrl || new URL(requestUrl).origin).replace(/\/+$/, "");
}

/**
 * The RSS 2.0 feed at `/rss.xml`. It has the site's title, link and description and no items.
 * The old hand-written entries are dropped. The feed is redesigned after cutover.
 */
export function buildEmptyFeed(base: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${xmlText(SITE_NAME)}</title>`,
    `    <link>${xmlText(base)}/</link>`,
    `    <description>${xmlText(SITE_DESCRIPTION)}</description>`,
    "    <language>en</language>",
    `    <atom:link href="${xmlText(base)}/rss.xml" rel="self" type="application/rss+xml"/>`,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
