/**
 * The one counting rule for deliveries (data-model item 107). A segment played from a record or
 * tape on air is not a performance: it never counts as a performance, a debut, a gap or a
 * "song performed". The counting rules (`src/lib/data/counting/where.ts`) build their list of
 * performed deliveries from this function, and the import's stress check asks it too.
 */
export function countsAsPerformance(delivery: string | null | undefined): boolean {
  return delivery !== "RECORDING_PLAYED";
}
