/**
 * The text side of the editor's `[[` suggestions (HSA-505): where the writer is inside an open
 * link, the wikilink to write for a record, and the text after a pick. Pure: no database, no
 * React. The forms are the ones the resolver reads (`src/lib/wikilinks.ts`, `PREFIX_KIND`).
 */

/** The kinds of record the suggestions offer: a show, a work, a person, a place. */
export const LINK_KINDS = ["show", "work", "person", "place"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** The word for a kind in the "+ New <kind>" option and in the suggestions' small line. */
export const LINK_KIND_WORDS: Record<LinkKind, string> = { show: "show", work: "song", person: "person", place: "place" };

/** The type prefix of a link to each kind. A show has none: its link is its date. */
const PREFIX: Record<Exclude<LinkKind, "show">, string> = { work: "song", person: "person", place: "place" };

/** A suggestion for the open `[[`: what it is, how it reads, and the wikilink to write. */
export interface LinkSuggestion {
  key: string;
  kind: LinkKind;
  label: string;
  detail: string | null;
  /** The whole `[[…]]` to write. */
  link: string;
}

/** A name that would break a link: a bracket, a bar, a hash or a line break. */
const BREAKS_LINK = /[[\]|#\n]/;

/** The wikilink of a record by its name, or null when the name cannot sit inside a link. A show takes its date as written. */
export function wikilinkOf(kind: LinkKind, name: string): string | null {
  const target = name.trim();
  if (target === "" || BREAKS_LINK.test(target)) return null;
  return kind === "show" ? `[[${target}]]` : `[[${PREFIX[kind]}:${target}]]`;
}

/** The place of an open `[[` before the caret: where it starts and what is typed after it. */
export interface OpenLink {
  /** The index of the `[[`. */
  start: number;
  query: string;
}

/**
 * The link the caret is inside, when the writer has typed `[[` and not closed it on the same line.
 * The text after `[[` is the query. A closed `]]` or a line break between the `[[` and the caret ends it.
 */
export function openLink(text: string, caret: number): OpenLink | null {
  const before = text.slice(0, caret);
  const start = before.lastIndexOf("[[");
  if (start === -1) return null;
  const query = before.slice(start + 2);
  if (/[\]\n]/.test(query)) return null;
  return { start, query };
}

/**
 * The text after a pick: the open `[[…` and any `]]` the caret stands before become the link.
 * The caret goes after the link.
 */
export function insertLink(text: string, open: OpenLink, caret: number, link: string): { text: string; caret: number } {
  const after = text.slice(caret);
  const rest = after.startsWith("]]") ? after.slice(2) : after;
  return { text: text.slice(0, open.start) + link + rest, caret: open.start + link.length };
}
