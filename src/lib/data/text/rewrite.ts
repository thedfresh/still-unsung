/**
 * The pure half of the text module (architecture 2.15): find each wikilink in a text and
 * replace it with a Markdown link or with plain words. No database: `render.ts` supplies the
 * answers.
 */

/** What a wikilink names, as written: a type prefix (none for a date), the target and the link text. */
export interface Wikilink {
  /** The whole `[[…]]`, as written. */
  raw: string;
  /** `song`, `band`, `musician`, `venue`, `guide`, `segment`, …; null for a date. */
  prefix: string | null;
  target: string;
  /** The text after `|`, when the author wrote it. */
  text: string | null;
}

/** What a target turns into: a link, or only words (a private, missing or unknown target). */
export interface Resolution {
  label: string;
  path: string | null;
}

const WIKILINK = /\[\[([^[\]\n]+)\]\]/g;

/** Read one `[[…]]`. The part after `#` (a heading) is dropped. */
function parseWikilink(raw: string, inner: string): Wikilink {
  const bar = inner.search(/(?<!\\)\|/);
  const head = (bar === -1 ? inner : inner.slice(0, bar)).trim();
  const text = bar === -1 ? null : inner.slice(bar + 1).replace(/\\\|/g, "|").trim() || null;
  const colon = head.indexOf(":");
  const hasPrefix = colon > 0 && /^[a-z]+$/i.test(head.slice(0, colon).trim());
  const prefix = hasPrefix ? head.slice(0, colon).trim().toLowerCase() : null;
  const rest = (hasPrefix ? head.slice(colon + 1) : head).trim();
  const hash = rest.indexOf("#");
  return { raw, prefix, target: (hash === -1 ? rest : rest.slice(0, hash)).trim(), text };
}

/** Every wikilink of a text, in order. */
export function wikilinksOf(markdown: string): Wikilink[] {
  return [...markdown.matchAll(WIKILINK)].map((match) => parseWikilink(match[0], match[1]));
}

/** Words safe inside the brackets of a Markdown link. */
function escapeLabel(text: string): string {
  return text.replace(/[\\[\]`*_<>]/g, (char) => `\\${char}`);
}

/** The text with each wikilink as the author's words: its link text, else its target. No record is read. */
export function plainWikilinks(text: string): string {
  return text.replace(WIKILINK, (raw, inner: string) => {
    const link = parseWikilink(raw, inner);
    return link.text ?? link.target;
  });
}

/** The text with each wikilink replaced: `[label](path)` when the answer has a path, else the plain label. */
export function replaceWikilinks(markdown: string, answerFor: (link: Wikilink) => Resolution | null): string {
  return markdown.replace(WIKILINK, (raw, inner: string) => {
    const link = parseWikilink(raw, inner);
    const answer = answerFor(link);
    if (!answer) return escapeLabel(link.text ?? link.target);
    const label = escapeLabel(link.text ?? answer.label);
    return answer.path ? `[${label}](${answer.path})` : label;
  });
}
