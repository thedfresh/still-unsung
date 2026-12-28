import { citeWords } from "@/lib/cite";
import { LICENSE_TEXT, LICENSE_URL, SITE_NAME } from "@/lib/site-config";

/** Where a markdown copy points: the plain address of the page it copies (`/shows/ripple-1`), whole. */
export function canonicalUrl(origin: string, path: string): string {
  return `${origin.replace(/\/+$/, "")}${path}`;
}

/** The address of a page's markdown copy: its own address with `.md` at the end. */
export function markdownPath(path: string): string {
  return `${path}.md`;
}

/** Make the site-relative links of a markdown text whole, so the copy reads on its own. */
export function absoluteLinks(markdown: string, origin: string): string {
  return markdown.replace(/\]\(\//g, `](${origin.replace(/\/+$/, "")}/`);
}

/**
 * The end every copy has: the license (`LICENSE_TEXT`) and the address to cite, in the words of the
 * page's citation (it adds the access date).
 */
export function copyEnd(page: { title: string; url: string; accessed: Date }): string[] {
  const words = citeWords(page);
  return [
    "---",
    `License: [${LICENSE_TEXT}](${LICENSE_URL}).`,
    `Cite as: ${SITE_NAME}, “${words.title}”, ${words.url}, accessed ${words.accessed}.`,
  ];
}
