/** The words of the search results page (HSA-678). Pure: no database, no React. */

/** The column headings of a table of records found. */
export const FOUND_COLUMNS = { name: "Name", kind: "Kind", shows: "Shows", first: "First", last: "Last" } as const;

/** The count beside a heading of what a search found: "3 found"; "20 of 57 found" when the page lists only some. */
export function foundCount(listed: number, found: number): string {
  return listed < found ? `${listed} of ${found} found` : `${found} found`;
}

/** The link to the page of a year, a month or a day: "See all of 1978". The Dates picker says it too. */
export function seeAllOf(date: string | number): string {
  return `See all of ${date}`;
}
