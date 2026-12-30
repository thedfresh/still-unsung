import type { PublicTimelineCard } from "@/lib/data/public/card-types";

/**
 * The roll-up of a list of shows (plan log, 2026-12-30, "One design: the row of a show with its
 * setlist, and the roll-up"): shows share one row only when nothing but the date tells them apart.
 * They must be next to each other in the list, with the same band and the same venue, and none may
 * have a known setlist or a recording. A row also keeps a show to itself when it would hide a mark
 * that a row draws once for all its shows: the place's "?" and the kind of show; and a show with a
 * status (canceled, spurious), a date range, or no known place or year stays alone. Shows at
 * different venues, or in different months, never share a row.
 */

/** What the rule reads of a show. */
export type RollUpShow = Pick<PublicTimelineCard, "id" | "date" | "placeLine" | "placeCertainty" | "band" | "kind" | "statusWords" | "listed" | "hasRecording">;

/** From this many shows, a row gives the first and last date on the left and every date in columns on the right; below it, each date has its own line. */
export const ROLL_COLUMNS_FROM = 4;

/** The row's layout for its number of shows: one show, a line for each date, or the dates in columns. */
export function rollLayout(count: number): "one" | "lines" | "columns" {
  if (count <= 1) return "one";
  return count < ROLL_COLUMNS_FROM ? "lines" : "columns";
}

/** The key of what a row shows once for all its shows; null for a show that never shares a row. */
function rollKey(show: RollUpShow): string | null {
  if (show.listed || show.hasRecording || show.statusWords) return null;
  if (!show.band || show.placeLine.length === 0 || show.date.dateYear === null || show.date.dateEndYear !== null) return null;
  // The place line as the row reads it: every name, and the venue's "?". The year and the month
  // cut a row at a month's end, on every address: each address shows the one stored list.
  return JSON.stringify([show.date.dateYear, show.date.dateMonth, show.band.slug ?? show.band.name, show.placeLine.map((part) => [part.name, part.slug]), show.placeCertainty, show.kind]);
}

/**
 * The rows of a list of shows, in the list's order: each row is one show, or a run of shows that
 * share a row. A row never crosses a month's end: the shows with no known month are a group of
 * their own, as their heading "Month not known" is.
 */
export function rollUp<T extends RollUpShow>(shows: readonly T[]): T[][] {
  const rows: T[][] = [];
  let lastKey: string | null = null;
  for (const show of shows) {
    const key = rollKey(show);
    const row = rows.at(-1);
    if (row && key !== null && key === lastKey) row.push(show);
    else rows.push([show]);
    lastKey = key;
  }
  return rows;
}

/** The shows of each row that holds more than one, by ID: what the list's filter style needs (`rollUpStyle`). */
export function rolledIds(rows: readonly (readonly RollUpShow[])[]): number[][] {
  return rows.filter((row) => row.length > 1).map((row) => row.map((show) => show.id));
}

/**
 * The style that keeps a rolled-up row true while a filter hides some of its shows. The shows
 * hidden lose their own date lines by their ID (`hiddenCardsStyle`). This style hides a row with
 * no show left, and in a row with some left it picks the words drawn for them: the first and the
 * last date left, and their count. The row draws one choice of words for each count and each
 * date (`data-from`, `data-to`, `data-count`), and shows the whole row's by default.
 */
export function rollUpStyle(rolls: readonly (readonly number[])[], shown: ReadonlySet<number>): string[] {
  const rules: string[] = [];
  for (const ids of rolls) {
    const left = ids.flatMap((id, index) => (shown.has(id) ? [index + 1] : []));
    if (left.length === ids.length) continue;
    const row = `[data-roll="${ids[0]}"]`;
    if (left.length === 0) {
      rules.push(`${row}{display:none!important}`);
      continue;
    }
    rules.push(`${row} :is([data-from],[data-to],[data-count])>*{display:none!important}`);
    const first = left[0];
    const last = left[left.length - 1];
    rules.push(`${row} [data-from]>:nth-child(${first}),${row} [data-to]>:nth-child(${last}),${row} [data-count]>:nth-child(${left.length}){display:inline!important}`);
    if (left.length === 1) rules.push(`${row} [data-upto]{display:none!important}`);
  }
  return rules;
}
