/**
 * The show order and the partial-date order for Prisma reads (HSA-270). The show order is the
 * database view `show_order` (Prisma view `ShowOrder`): sort shows by its ordinal, never by their
 * date parts. Use it in `orderBy` only: a per-row `select` of the ordinal reruns the view for
 * each row. Raw SQL uses `sql.ts`.
 */

/** Sort shows in the one show order: `orderBy: showOrderBy("desc")` lists the newest first. */
export function showOrderBy(direction: "asc" | "desc" = "asc") {
  return { order: { ordinal: direction } } as const;
}

/**
 * The order of other dated records (a band's members, by the start of their dates): by the start
 * date, a missing year, month or day first, as in the show order; then the ID.
 */
export function startDateOrderBy() {
  return [
    { dateYear: { sort: "asc", nulls: "first" } } as const,
    { dateMonth: { sort: "asc", nulls: "first" } } as const,
    { dateDay: { sort: "asc", nulls: "first" } } as const,
    { id: "asc" } as const,
  ];
}
