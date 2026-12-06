/** The lowest bar, in percent of the full height: a year with one show still shows a bar. */
export const LEAST_BAR_PERCENT = 6;

/**
 * The height of a year's bar on the homepage (HSA-390), in percent of the full height. The
 * tallest year fills the height; the others are in proportion to it, never lower than
 * `LEAST_BAR_PERCENT`. A year with no show has no bar (0).
 */
export function barPercent(count: number, most: number): number {
  if (count <= 0 || most <= 0) return 0;
  return Math.min(100, Math.max(LEAST_BAR_PERCENT, Math.round((count / most) * 100)));
}
