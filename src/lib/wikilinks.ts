/**
 * Read the links in a text (data-model item 52, `docs/wikilinks.md` in the planning repository).
 * The save (`rewriteBacklinks`) and the legacy import both read links here, so they agree.
 * This file only reads text. It never looks at the database.
 */

export type WikilinkKind = "show" | "work" | "band" | "person" | "place" | "source" | "guide";

/** One wikilink: what it points at, as written. The target is trimmed and has no link text. */
export interface Wikilink {
  kind: WikilinkKind;
  /** A date with an optional label for a show, a title or name, or a guide slug. */
  target: string;
}

export interface TextLinks {
  wikilinks: Wikilink[];
  urls: string[];
}

/** The type prefixes that name one kind of record. */
const PREFIX_KIND: Record<string, WikilinkKind> = {
  song: "work",
  band: "band",
  musician: "person",
  person: "person",
  venue: "place",
  place: "place",
  // An album or a book is a source kind: the three names are the same link.
  source: "source",
  album: "source",
  book: "source",
  guide: "guide",
};

const DATE_LINK = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(early|late))?$/i;

export function findUrls(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s<>)\]"']+/gi)].map((m) => m[0].replace(/[.,;]+$/, ""));
}

/** A full date, as a show link names it: `1978-10-14` or `1978-10-14 late`. */
export function parseShowDate(text: string): { year: number; month: number; day: number; label: string | null } | null {
  const m = DATE_LINK.exec(text.trim());
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), label: m[4] ? m[4].toLowerCase() : null };
}

/** The part before the link text (`|`) and before a heading (`#`). */
function targetOf(inner: string): string {
  const bar = inner.search(/(?<!\\)\|/);
  const head = bar === -1 ? inner : inner.slice(0, bar);
  const hash = head.indexOf("#");
  return (hash === -1 ? head : head.slice(0, hash)).trim();
}

/**
 * The wikilinks of a text that name one record we can find. A date links a show. A
 * `segment:` or old `performance:` link links the show of its date. Partial dates, `recording:`
 * and unknown types give no row: the page resolves them when it renders.
 */
export function findWikilinks(text: string): Wikilink[] {
  const found: Wikilink[] = [];
  for (const match of text.matchAll(/\[\[([^[\]\n]+)\]\]/g)) {
    const target = targetOf(match[1]);
    if (target === "") continue;
    if (parseShowDate(target)) {
      found.push({ kind: "show", target });
      continue;
    }
    const colon = target.indexOf(":");
    if (colon === -1) continue;
    const prefix = target.slice(0, colon).trim().toLowerCase();
    const rest = target.slice(colon + 1).trim();
    if (rest === "") continue;
    if (prefix === "segment" || prefix === "performance") {
      const date = rest.split("/")[0].trim();
      if (parseShowDate(date)) found.push({ kind: "show", target: date });
      continue;
    }
    const kind = PREFIX_KIND[prefix];
    if (kind) found.push({ kind, target: rest });
  }
  return found;
}

/** Every wikilink and external URL of a text. */
export function readLinks(text: string): TextLinks {
  return { wikilinks: findWikilinks(text), urls: findUrls(text) };
}
