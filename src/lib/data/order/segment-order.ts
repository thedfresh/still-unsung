/**
 * The order of segments inside a show (the design's module 2.3): by the set's position, then the
 * set, then the sort key. `sortKey` is stored with byte order (collation "C"), so the database
 * order is the reading order. The ID breaks a tie that should never happen.
 */
export function segmentOrderBy() {
  return [{ set: { position: "asc" } } as const, { setId: "asc" } as const, { sortKey: "asc" } as const, { id: "asc" } as const];
}
