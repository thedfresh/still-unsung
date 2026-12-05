/**
 * The lead of a note: its first line as plain words, cut to a short length, for a card in a list
 * (the year list, HSA-385). Pure: no database. A wikilink becomes the author's words, as a
 * private or missing target does in `renderText`, so a lead never names a private record.
 */
import { replaceWikilinks } from "./rewrite";

/** About how long a lead is, in characters. */
export const LEAD_LENGTH = 140;

/** Markdown marks that a plain line drops: a heading, a quote or a list mark at the start, emphasis and code marks. */
function plainMarkdown(line: string): string {
  return line
    .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|\*|`)(\S(?:.*?\S)?)\1/g, "$2")
    .replace(/(?<![\p{L}\p{N}])(__|_)(\S(?:.*?\S)?)\1(?![\p{L}\p{N}])/gu, "$2")
    .replace(/\\([\\`*_[\]()#+\-.!|<>])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The first line of a note with words in it, as plain text. A line with no letter or digit (a
 * rule, a table row) is skipped. A line longer than `max` is cut at the last space before `max`
 * and ends with "…". Null for a note with no words.
 */
export function noteLead(markdown: string, max: number = LEAD_LENGTH): string | null {
  const line = markdown
    .split(/\r?\n/)
    .map((one) => plainMarkdown(replaceWikilinks(one, () => null)))
    .find((one) => /[\p{L}\p{N}]/u.test(one));
  if (!line) return null;
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}
