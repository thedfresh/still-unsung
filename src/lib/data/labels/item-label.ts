/**
 * The name of a repeated item in an admin list (HSA-538): what the item is (a person, a name, a
 * passage, a work), never its row number. Its fields say that name ("When Robert Hunter joined").
 *
 * - An item with no words yet (a new, empty row) is "the new <thing>" ("the new member").
 * - Two items that read alike get "no. 1", "no. 2" after the name, in list order, so every name
 *   is unique. An item that reads like no other keeps its plain name.
 *
 * Name an item by words that do not change while the curator types in it (a picked person, the
 * saved spelling of a name), so a field keeps its label under the cursor.
 */

/** The name of one item: its own words, trimmed, else "the new <thing>". */
export function itemName(words: string | null | undefined, thing: string): string {
  const text = (words ?? "").trim();
  return text === "" ? `the new ${thing}` : text;
}

/** The names of a list of items, in the list's order, by `itemName`; names that read alike get "no. N". */
export function itemNames<T>(items: readonly T[], wordsOf: (item: T) => string | null | undefined, thing: string): string[] {
  const names = items.map((item) => itemName(wordsOf(item), thing));
  const same = (name: string) => name.toLowerCase();
  const total = new Map<string, number>();
  for (const name of names) total.set(same(name), (total.get(same(name)) ?? 0) + 1);
  const seen = new Map<string, number>();
  return names.map((name) => {
    if ((total.get(same(name)) ?? 0) < 2) return name;
    const nth = (seen.get(same(name)) ?? 0) + 1;
    seen.set(same(name), nth);
    return `${name} no. ${nth}`;
  });
}

/** `itemNames` by each item's key, for a list whose rows render apart. */
export function itemNamesByKey<T extends { key: string }>(items: readonly T[], wordsOf: (item: T) => string | null | undefined, thing: string): Map<string, string> {
  const names = itemNames(items, wordsOf, thing);
  return new Map(items.map((item, at) => [item.key, names[at]]));
}

/**
 * The names of a list of plain texts with no key of their own (a work's other names): each by its
 * text in quotes, "the name "Box of Rain"", else "the new name". Such a row has nothing else to be
 * called by, so its name follows the text as it is typed.
 */
export function quotedNames(texts: readonly string[], noun: string): string[] {
  return itemNames(texts, (text) => (text.trim() === "" ? "" : `the ${noun} "${text.trim()}"`), noun);
}

/**
 * `quotedNames` by the saved texts (HSA-541), so a row keeps its name while its text is typed. A
 * text that is saved names itself, wherever it moved. A text that is not saved takes the saved text
 * at its place when that text is gone from the list (the row was edited); else it is new.
 */
export function savedQuotedNames(texts: readonly string[], saved: readonly string[], noun: string): string[] {
  const savedSet = new Set(saved);
  const current = new Set(texts);
  const words = texts.map((text, at) => (savedSet.has(text) ? text : saved[at] !== undefined && !current.has(saved[at]) ? saved[at] : ""));
  return quotedNames(words, noun);
}

/** The names of notes, by their first words ("the note "Taped from the soundboard…""); a note with no text yet is "the new note". */
export function noteNames<T extends { key: string }>(notes: readonly T[], bodyOf: (note: T) => string): Map<string, string> {
  return itemNamesByKey(
    notes,
    (note) => {
      const words = firstWords(bodyOf(note));
      return words === "" ? "" : `the note "${words}"`;
    },
    "note",
  );
}

/**
 * The names of outside IDs, by their system ("the Archive.org ID"). Two IDs of one system add the
 * value ("the Archive.org ID "gd1977""); an ID with no system yet is "the new outside ID".
 */
export function externalIdNames<T extends { key: string; value: string }>(rows: readonly T[], systemOf: (row: T) => string | null): Map<string, string> {
  const bySystem = (row: T) => {
    const system = systemOf(row);
    return system ? `the ${system} ID` : "";
  };
  const count = new Map<string, number>();
  for (const row of rows) count.set(bySystem(row), (count.get(bySystem(row)) ?? 0) + 1);
  return itemNamesByKey(
    rows,
    (row) => {
      const base = bySystem(row);
      return base !== "" && (count.get(base) ?? 0) > 1 && row.value.trim() !== "" ? `${base} "${row.value.trim()}"` : base;
    },
    "outside ID",
  );
}

/** The names of mentions, by the record each names ("the mention of Box of Rain"); a mention with no record yet is "the new mention". */
export function mentionNames<T extends { key: string; target: { label: string } | null }>(rows: readonly T[]): Map<string, string> {
  return itemNamesByKey(rows, (row) => (row.target && row.target.label.trim() !== "" ? `the mention of ${row.target.label.trim()}` : ""), "mention");
}

/** A name at the start of a sentence or a title: its first letter in capitals ("The note "Taped…""). */
export const capitalFirst = (name: string): string => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

/** The first words of a text, for a note's name: up to `max` words, with "…" when the text goes on. */
export function firstWords(text: string, max = 6): string {
  const words = text.replace(/[*_`#>[\]]/g, "").trim().split(/\s+/).filter((w) => w !== "");
  return words.length > max ? `${words.slice(0, max).join(" ")}…` : words.join(" ");
}
