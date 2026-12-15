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

/** The first words of a text, for a note's name: up to `max` words, with "…" when the text goes on. */
export function firstWords(text: string, max = 6): string {
  const words = text.replace(/[*_`#>[\]]/g, "").trim().split(/\s+/).filter((w) => w !== "");
  return words.length > max ? `${words.slice(0, max).join(" ")}…` : words.join(" ");
}
