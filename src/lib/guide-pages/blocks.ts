/**
 * The blocks of a guide page's text (HSA-57): a guide is one Markdown text, and a fenced block
 * marks what the site draws as more than prose. Pure: no database, no React.
 *
 * A Listen block names a recording and says why to play it. Its first line is the show's date link
 * and the archive item's name; each "Also:" line is one more thing to hear; the rest is the reason.
 *
 *     ```listen
 *     [[1978-05-27 late]] rh1978-05-27.sbd.moore
 *     Hunter alone, then the full band.
 *     Also: [[1978-05-28 late]], the last show of the run.
 *     ```
 *
 * A Go deeper block lists further study, one line each, by what it is:
 *
 *     ```deeper
 *     Deadcast: [An episode](https://example.org) What it covers.
 *     Album: [[album:Tiger Rose]]
 *     Read: [An essay](https://example.org), its site
 *     ```
 *
 * A guide with a block has the textbook layout: a chapter for each "## " heading, the recordings
 * in the margin beside the paragraph above them, and the further study under the chapter.
 */
import { slugify } from "@/lib/data/addresses/slugs";
import { wikilinksOf, type Wikilink } from "@/lib/data/text/rewrite";
import { kindOfPrefix } from "@/lib/wikilinks";

export interface ListenBlock {
  /** The show's date link as written, or null when the first line has none. */
  show: Wikilink | null;
  /** The name of the archive item, or null when the first line has none. */
  item: string | null;
  /** Markdown: why a reader should play it. */
  why: string;
  /** Markdown, one per "Also:" line. */
  also: string[];
}

/** What a line of a Go deeper block is, by its first word. "Watch" shares the reading list. */
export const DEEPER_KINDS = ["deadcast", "album", "read", "watch"] as const;
export type DeeperKind = (typeof DEEPER_KINDS)[number];

export interface DeeperLine {
  kind: DeeperKind;
  /** Markdown, without the first word. */
  text: string;
}

/** A piece of a chapter's text, with the recordings that stand beside it. */
export interface GuideUnit {
  text: string;
  listen: ListenBlock[];
}

export interface GuideChapter {
  /** The heading without its years, and its address on the page. */
  title: string;
  id: string;
  /** "1978–84" from "(1978-84)" at the end of the heading; null when it has none. */
  years: string | null;
  units: GuideUnit[];
  deeper: DeeperLine[];
  /** The Go deeper lines with no known first word. Readers do not see them; the preview says so. */
  unread: string[];
}

export interface Guide {
  /** The text before the first chapter. */
  opening: string;
  /** How many blocks stand before the first chapter. Readers do not see them; the preview says so. */
  misplaced: number;
  chapters: GuideChapter[];
}

// No line inside a block starts a fence, so an unclosed block stays text that everyone sees: it never takes the prose after it.
const BLOCK = /^```(listen|deeper)[ \t]*\n((?:(?!```).*\n)*)^```[ \t]*$/gm;
const HEADING = /^##[ \t]+(.+?)[ \t]*$/gm;
const HEADING_YEARS = /^(.*\S)\s*\((\d{4})\s*[-–]\s*(\d{4}|\d{2})\)$/;

const unix = (body: string) => body.replace(/\r\n?/g, "\n");

/** True for a page at `/guides/…`. The pages with an address of their own (About, the home page's welcome) are plain text, with no blocks. */
export const takesGuideBlocks = (publicHref: string | null): boolean => publicHref?.startsWith("/guides/") ?? false;

/** True for a guide that takes the textbook layout: its text has a Listen or a Go deeper block. */
export function hasGuideBlocks(body: string): boolean {
  return unix(body).search(BLOCK) !== -1;
}

/** Read the inside of a Listen block. */
export function parseListen(inner: string): ListenBlock {
  const [first = "", ...rest] = inner.trim().split("\n");
  const show = wikilinksOf(first).find((link) => link.prefix === null) ?? null;
  const item = (show ? first.replace(show.raw, " ") : first).trim();
  // Without a date link or one bare word after it, the first line is prose, not a recording.
  const named = show !== null && /^\S+$/.test(item);
  const also: string[] = [];
  const why: string[] = [];
  for (const line of named ? rest : [first, ...rest]) {
    const more = /^\s*also:\s*(.*)$/i.exec(line);
    if (!more) why.push(line);
    else if (more[1].trim() !== "") also.push(more[1].trim());
  }
  return { show: named ? show : null, item: named ? item : null, why: why.join("\n").trim(), also };
}

/** Read the inside of a Go deeper block. A line with no known first word is unread. */
export function parseDeeper(inner: string): { lines: DeeperLine[]; unread: string[] } {
  const lines: DeeperLine[] = [];
  const unread: string[] = [];
  for (const line of inner.split("\n")) {
    const found = /^\s*(?:[-*]\s+)?(\w+):\s*(.+?)\s*$/.exec(line);
    const kind = DEEPER_KINDS.find((one) => one === found?.[1].toLowerCase());
    if (found && kind) lines.push({ kind, text: found[2] });
    else if (line.trim() !== "") unread.push(line.trim());
  }
  return { lines, unread };
}

/** The title an album line names: the target of its first source link, with straight apostrophes as the archive writes them. */
export function albumTitleOf(line: DeeperLine): string | null {
  const link = wikilinksOf(line.text).find((one) => one.prefix !== null && kindOfPrefix(one.prefix) === "source");
  return link ? straightQuotes(link.target) : null;
}

export const straightQuotes = (text: string): string => text.replace(/[‘’]/g, "'");

/** A text cut before its last paragraph, so a recording stands beside the paragraph above it. A list or a quote is never cut. */
function beforeLastParagraph(text: string): [string, string] {
  const at = text.trimEnd().search(/\n[ \t]*\n(?![\s\S]*\n[ \t]*\n)/);
  if (at === -1) return ["", text];
  const last = text.slice(at).trim();
  return /^(?:[-*+>|]|\d+[.)]|\s)/.test(last) ? ["", text] : [text.slice(0, at), last];
}

function chapterOf(heading: string, body: string, taken: Set<string>): GuideChapter {
  const years = HEADING_YEARS.exec(heading);
  const title = years ? years[1] : heading;
  const base = slugify(title) || "chapter";
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);

  const units: GuideUnit[] = [];
  const deeper: DeeperLine[] = [];
  const unread: string[] = [];
  const addText = (text: string) => {
    if (text.trim() !== "") units.push({ text: text.trim(), listen: [] });
  };
  let from = 0;
  for (const match of body.matchAll(BLOCK)) {
    const text = body.slice(from, match.index);
    from = match.index + match[0].length;
    if (match[1] === "deeper") {
      addText(text);
      const inside = parseDeeper(match[2]);
      deeper.push(...inside.lines);
      unread.push(...inside.unread);
      continue;
    }
    if (text.trim() !== "") for (const part of beforeLastParagraph(text)) addText(part);
    if (units.length === 0) units.push({ text: "", listen: [] });
    units[units.length - 1].listen.push(parseListen(match[2]));
  }
  addText(body.slice(from));
  const end = years ? (years[2].slice(0, 2) === years[3].slice(0, 2) && years[3].length === 4 ? years[3].slice(2) : years[3]) : "";
  return { title, id, years: years ? `${years[2]}–${end}` : null, units, deeper, unread };
}

/** Read a guide's text into its opening and its chapters. A block in the opening is left out: a recording belongs to a chapter. */
export function parseGuide(source: string): Guide {
  const body = unix(source);
  const headings = [...body.matchAll(HEADING)];
  const taken = new Set<string>();
  const before = body.slice(0, headings[0]?.index ?? body.length);
  const opening = before.replace(BLOCK, "").trim();
  const misplaced = [...before.matchAll(BLOCK)].length;
  const chapters = headings.map((heading, i) => chapterOf(heading[1], body.slice(heading.index + heading[0].length, headings[i + 1]?.index ?? body.length), taken));
  return { opening, misplaced, chapters };
}

/** A new Listen block for the editor, on lines of its own. */
export function listenBlockText(choice: { show: string; item: string }): string {
  return `\n\n\`\`\`listen\n[[${choice.show}]] ${choice.item}\nWhy listen.\nAlso: \n\`\`\`\n\n`;
}

/** A new Go deeper block for the editor. */
export const DEEPER_BLOCK_TEXT = "\n\n```deeper\nDeadcast: [Episode title](https://) What it covers.\nAlbum: [[album:Album title]]\nRead: [Title](https://), where it is from\n```\n\n";
