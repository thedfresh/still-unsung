/**
 * The one-line summaries of a record page's closed groups (HSA-517): "Names: 2", "Page text: 240
 * words · public", "Members: Robert Hunter, Kevin Morgenstern … · 1977–1978". Pure: no database.
 */

/** What a closed group's summary adds while the group holds unsaved changes: "Names: 2 · changed". */
export const GROUP_CHANGED = "changed";

/** The parts of a summary that have something to say, joined by " · "; "None" when none has. */
export function summaryWords(parts: ReadonlyArray<string | null | undefined | false>): string {
  const said = parts.filter((part): part is string => typeof part === "string" && part.trim() !== "");
  return said.length === 0 ? "None" : said.join(" · ");
}

/** "Notes: 2", or null for none: a count with its label. */
export function countPart(label: string, count: number): string | null {
  return count === 0 ? null : `${label}: ${count}`;
}

/**
 * "Members: Robert Hunter, Kevin Morgenstern …": the first names of a list, and "…" when more
 * follow. Null for an empty list. Empty names are left out.
 */
export function namesPart(label: string, names: readonly string[], shown = 2): string | null {
  const named = names.map((name) => name.trim()).filter((name) => name !== "");
  if (named.length === 0) return null;
  const head = named.slice(0, shown).join(", ");
  return `${label}: ${head}${named.length > shown ? " …" : ""}`;
}

/** The words of a text, as the page text's summary counts them. */
export function wordCount(text: string): number {
  const words = text.trim().split(/\s+/);
  return words[0] === "" ? 0 : words.length;
}

/** "Page text: 240 words · public": the length of the page text and who sees the record. */
export function pageTextSummary(text: string, readersSee: boolean): string {
  const count = wordCount(text);
  const length = count === 0 ? "Page text: none" : `Page text: ${count} ${count === 1 ? "word" : "words"}`;
  return summaryWords([length, readersSee ? "public" : "private"]);
}

/** "1977–1978", "from 1977", "to 1978", or null: the years a list of dated rows spans. */
export function yearSpanPart(years: ReadonlyArray<number | null>): string | null {
  const known = years.filter((year): year is number => year !== null);
  if (known.length === 0) return null;
  const first = Math.min(...known);
  const last = Math.max(...known);
  return first === last ? String(first) : `${first}–${last}`;
}

/**
 * The note at the right of a card's heading strip (HSA-527): "3 members", "1 name", or "none".
 * `plural` defaults to the singular with an "s".
 */
export function countNote(count: number, singular: string, plural = `${singular}s`): string {
  return count === 0 ? "none" : `${count} ${count === 1 ? singular : plural}`;
}

/** The whole number of a typed year, or null when it is empty or not a number. */
export function typedYear(text: string): number | null {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : null;
}
