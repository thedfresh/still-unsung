// The script files of a page's HTML, for `measure.ts` (HSA-606). No imports, so Node can load it.

/**
 * The script files a page loads: each `<script src>` and each `<link rel="modulepreload">`, once
 * each, in the order of the page. An inline script has no file: its bytes are in the HTML.
 */
export function scriptAddresses(html: string): string[] {
  const found = new Set<string>();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const src = tag.startsWith("<script") ? /\bsrc="([^"]+)"/.exec(tag)?.[1] : /\brel="modulepreload"/.test(tag) ? /\bhref="([^"]+)"/.exec(tag)?.[1] : undefined;
    if (src) found.add(src.replaceAll("&amp;", "&"));
  }
  return [...found];
}
