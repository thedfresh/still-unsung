/**
 * Fold a name for matching: lower case, no accents, and only letters and digits. "Café & Co."
 * and "cafe co" fold to the same text. The setlist's work search folds in code with `foldName`
 * and in SQL with `FOLD_FROM` and `FOLD_TO` (`translate`), so both use the one table below.
 */

/** Letters that have no Unicode decomposition. */
const EXTRA: Record<string, string> = { ø: "o", đ: "d", ł: "l", ħ: "h", ı: "i" };

function buildTable(): { from: string; to: string } {
  let from = "";
  let to = "";
  for (let code = 0xdf; code <= 0x17f; code += 1) {
    const char = String.fromCharCode(code);
    if (char !== char.toLowerCase()) continue; // Upper case is handled by `lower`.
    const base = EXTRA[char] ?? char.normalize("NFD")[0];
    if (base !== char && /^[a-z]$/.test(base)) {
      from += char;
      to += base;
    }
  }
  return { from, to };
}

const TABLE = buildTable();

/** The letters to translate, and what each becomes. Equal lengths: `translate` maps by position. */
export const FOLD_FROM = TABLE.from;
export const FOLD_TO = TABLE.to;

const MAP = new Map([...FOLD_FROM].map((char, i) => [char, FOLD_TO[i]]));

export function foldName(text: string): string {
  const mapped = [...text.toLowerCase()].map((char) => MAP.get(char) ?? char).join("");
  return mapped
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * The name rule on names folded already: true when any of them holds the folded text. An empty
 * text holds in every list. `holdsName` (`src/lib/data/search/fold.ts`) folds first; an instant
 * list (`src/lib/lists/instant.ts`) folds its rows once and calls this on each key.
 */
export function holdsFolded(folded: readonly string[], text: string): boolean {
  const needle = foldName(text);
  return needle === "" || folded.some((name) => name.includes(needle));
}
