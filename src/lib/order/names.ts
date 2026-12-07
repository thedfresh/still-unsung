/**
 * The one name sort (HSA-270): every list of names sorts with `compareNames`. Raw SQL that must
 * sort by name before a limit uses the same rule as `sort_name(...)` (`nameSortSql`,
 * `src/lib/data/order/sql.ts`); `tests/db/show-order.test.ts` checks that the two agree.
 */

/**
 * The sort form of a name (folded requirement I18): the name in lower case, without leading
 * punctuation and without a leading "The", "A" or "An". "The Band" sorts under B and
 * `"William Tell" Bridge` under W. A name that is only an article or only punctuation keeps it.
 */
export function sortName(name: string): string {
  const text = name.trim().toLowerCase();
  const unpunctuated = text.replace(/^[^\p{L}\p{N}]+/u, "");
  const base = unpunctuated === "" ? text : unpunctuated;
  const stripped = base.replace(/^(?:the|an|a)\s+/, "").replace(/^[^\p{L}\p{N}]+/u, "");
  return stripped === "" ? base : stripped;
}

/** Compare two names by their sort form, then by the plain name so the order is stable. */
export function compareNames(a: string, b: string): number {
  const bySort = sortName(a).localeCompare(sortName(b), "en");
  return bySort !== 0 ? bySort : a.localeCompare(b, "en");
}

/** A record in a list of names: its ID and the name it sorts by. */
export interface NamedRecord {
  id: number;
  name: string;
}

/**
 * The order of the admin's record lists (HSA-404): by name with the one name sort, then by ID,
 * so two records with the same name keep one order.
 */
export function compareNamedRecords(a: NamedRecord, b: NamedRecord): number {
  return compareNames(a.name, b.name) || a.id - b.id;
}

/**
 * The records just before and just after one record in the list order (`compareNamedRecords`):
 * the song editor's previous and next links (HSA-404). Null at an end of the list, and both null
 * when the record is not in `rows`.
 */
export function nameNeighbours<T extends NamedRecord>(rows: readonly T[], id: number): { previous: T | null; next: T | null } {
  const sorted = [...rows].sort(compareNamedRecords);
  const at = sorted.findIndex((row) => row.id === id);
  if (at < 0) return { previous: null, next: null };
  return { previous: sorted[at - 1] ?? null, next: sorted[at + 1] ?? null };
}

/** The same neighbours as choices (an ID and a label), for an editor's previous and next links (HSA-437). */
export function nameNeighbourChoices(rows: readonly NamedRecord[], id: number): { previous: { id: number; label: string } | null; next: { id: number; label: string } | null } {
  const { previous, next } = nameNeighbours(rows, id);
  const choiceOf = (row: NamedRecord | null) => (row ? { id: row.id, label: row.name } : null);
  return { previous: choiceOf(previous), next: choiceOf(next) };
}

/** Sort records by a name, with the one name sort. Returns a new array. */
export function sortByName<T>(rows: readonly T[], name: (row: T) => string): T[] {
  return [...rows].sort((a, b) => compareNames(name(a), name(b)));
}
