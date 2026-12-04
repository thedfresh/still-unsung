/**
 * Whether two stored records differ in who can see them: one public, one private. A merge refuses
 * such a pair, because it would show private facts or hide public ones. A row with no public flag
 * is never counted as different. Pure: no database.
 */
export function differInVisibility(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return typeof a.isPublic === "boolean" && typeof b.isPublic === "boolean" && a.isPublic !== b.isPublic;
}
