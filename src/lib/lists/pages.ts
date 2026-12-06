/**
 * Paging of a long list (architecture 4.0, "Pager"; CONVENTIONS section 8). Pure: no database,
 * no React.
 */

/** One page of a list, with the whole count and the number of pages. */
export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pages: number;
}

/** The number of pages for `total` rows, `size` to a page. An empty list has one page. */
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

/** The page to show: the requested one, kept between 1 and the last page. */
export function pageWithin(requested: number, pages: number): number {
  return Math.min(Math.max(requested, 1), pages);
}

/** The number of a page's first row in the whole list, counted from 1: 101 on page 2 with 100 to a page. */
export function firstRowNumber(page: number, size: number): number {
  return (page - 1) * size + 1;
}

/** Cut one page from rows that are already in order. A page past the end gives the last page. */
export function cutPage<T>(rows: readonly T[], requested: number, size: number): Page<T> {
  const pages = pageCount(rows.length, size);
  const page = pageWithin(requested, pages);
  return { rows: rows.slice((page - 1) * size, page * size), total: rows.length, page, pages };
}
