/**
 * The grouped list of a record's list card (HSA-536, HSA-537): a person's roles, a band's shows, a
 * place's shows, a source's facts. Each group has a title, a count, the rows listed and at most
 * `ROWS_SHOWN` rows. Pure: no database, no React.
 */

/** One row of a group: a show (its date and place or band), a record by its name. */
export interface CardRow {
  /** Unique in its group. */
  key: string;
  /** The date of a show, or the record's name. */
  label: string;
  /** The second column: a show's place or band, a credit's kind, the fact a citation supports. */
  detail: string;
  /** The record's admin page; null when it has none. */
  href: string | null;
  /** Why the group's count leaves this show out: readers do not see it, or it does not count. */
  tag?: "private" | "not counted";
}

/**
 * What the data layer found for one group: how many count, how many are listed, and the rows (at
 * most `ROWS_SHOWN`). A group of shows lists every show and counts the counted ones (the lists'
 * Shows columns); a tagged row is one the count leaves out.
 */
export interface FoundGroup {
  count: number;
  listed: number;
  rows: CardRow[];
  /** The years of the first and last shows of a group of shows, from the show index. */
  years?: { first: number | null; last: number | null };
}

/** A group as the list card shows it: its key and its title. */
export interface CardGroup extends FoundGroup {
  key: string;
  title: string;
}

/** What a place's or source's list card shows (HSA-537): the kind line, the line under the name, and the groups. */
export interface ListCardFacts {
  /** "Place · theatre · part of Passaic, NJ", "Source · book". */
  kind: string;
  /** "Hunter played here at 2 shows · 1978", "Cited for 3 facts · no text yet". */
  line: string;
  groups: CardGroup[];
}

/** The rows a group shows at most; the count still says how many there are. */
export const ROWS_SHOWN = 200;

/** A group of rows, cut at `ROWS_SHOWN`; `count` says how many count, `listed` how many there are. */
export function foundGroup(rows: CardRow[], count = rows.length, years?: FoundGroup["years"]): FoundGroup {
  return { count, listed: rows.length, rows: rows.slice(0, ROWS_SHOWN), years };
}

/** What a group's strip says on its right: the count, "none", or "1 counted · 3 listed" when the count leaves rows out. */
export function groupCountWords(group: Pick<FoundGroup, "count" | "listed">): string {
  if (group.listed === 0) return "none";
  return group.listed > group.count ? `${group.count} counted · ${group.listed} listed` : String(group.count);
}

/** "1978–1985", one year, or null with no year known. */
export function yearSpanWords(years: FoundGroup["years"]): string | null {
  if (!years || (years.first === null && years.last === null)) return null;
  const { first, last } = years;
  return first === null || last === null || first === last ? String(first ?? last) : `${first}–${last}`;
}
