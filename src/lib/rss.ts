import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

/** Escape text for use inside an XML element or attribute. */
export function xmlText(value: string): string {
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

/** One entry of the feed. `html` is the entry's body as HTML; the feed escapes it. */
export interface FeedItem {
  title: string;
  /** The full address the entry links to. */
  link: string;
  /** The permanent ID: the same text every time, so a reader app never shows the entry twice. */
  guid: string;
  published: Date;
  html: string;
}

/**
 * The RSS 2.0 feed at `/rss.xml`: the site's title, link and description, then the items in the
 * order given (newest first). With no items the feed is still valid.
 */
export function buildFeed(base: string, items: readonly FeedItem[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${xmlText(SITE_NAME)}</title>`,
    `    <link>${xmlText(base)}/</link>`,
    `    <description>${xmlText(SITE_DESCRIPTION)}</description>`,
    "    <language>en</language>",
    `    <atom:link href="${xmlText(base)}/rss.xml" rel="self" type="application/rss+xml"/>`,
    ...items.flatMap((item) => [
      "    <item>",
      `      <title>${xmlText(item.title)}</title>`,
      `      <link>${xmlText(item.link)}</link>`,
      `      <guid isPermaLink="false">${xmlText(item.guid)}</guid>`,
      `      <pubDate>${item.published.toUTCString()}</pubDate>`,
      `      <description>${xmlText(item.html)}</description>`,
      "    </item>",
    ]),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
