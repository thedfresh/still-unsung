/**
 * The order of other dated records (a band's members, by the start of their dates): by the start
 * date, a missing year, month or day first, as in the show order; then the ID. The show order is
 * `show-order.ts`.
 */
export function startDateOrderBy() {
  return [
    { dateYear: { sort: "asc", nulls: "first" } } as const,
    { dateMonth: { sort: "asc", nulls: "first" } } as const,
    { dateDay: { sort: "asc", nulls: "first" } } as const,
    { id: "asc" } as const,
  ];
}
