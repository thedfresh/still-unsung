/**
 * The size rule of the Song and Place pages (user, 2026-12-29): a page changes with the number
 * of entries it lists (a song's performances, a place's shows).
 * - `none`: no entry.
 * - `one`: the one entry in full, with no key facts and no table: a feature block on a song page,
 *   the show with its setlist on a place page.
 * - `few` (2 to 5): the shows with their setlists, with no key facts, no tabs and no filter row.
 * - `many` (6 or more): the key facts, the tabs, the filter row and the full list.
 * A band page uses it too (HSA-675): only a `many` band has the key facts and the two tabs; any
 * other shows its setlists on the page. Person pages do not use it.
 */
export type EntrySize = "none" | "one" | "few" | "many";

/** The most entries a `few` page lists. One more is `many`. */
export const MOST_FEW_ENTRIES = 5;

/** The size of a page from the number of entries it lists. */
export function entrySize(entries: number): EntrySize {
  if (entries <= 0) return "none";
  if (entries === 1) return "one";
  return entries <= MOST_FEW_ENTRIES ? "few" : "many";
}
