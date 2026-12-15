"use client";

import { useState } from "react";

/**
 * The words that name each keyed row, as they were when the row first showed (HSA-541). A stored
 * row keeps its saved words while the curator types in it, so its fields keep their labels under
 * the cursor; a row added in the draft keeps its first words ("" for an empty row: "the new …").
 * The item-label helpers take these words in place of the typed ones.
 */
export function useSettledWords<T extends { key: string }>(items: readonly T[], wordsOf: (item: T) => string): (item: T) => string {
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(() => new Map(items.map((item) => [item.key, wordsOf(item)])));
  const missing = items.filter((item) => !seen.has(item.key));
  // A row that came after the first render: keep its words from now on (React's "state from the last render" pattern).
  if (missing.length > 0) setSeen(new Map([...seen, ...missing.map((item) => [item.key, wordsOf(item)] as const)]));
  return (item) => seen.get(item.key) ?? wordsOf(item);
}
