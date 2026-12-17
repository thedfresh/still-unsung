/**
 * The standard medleys (HSA-491, a working draft): pairs of songs Hunter played as one unit, so
 * the Complete setlist names a run made only of the two as one piece, "Peggy-O / Dire Wolf".
 * Matched by the work's slug, the work's public address, never by its title. The order here is
 * the order of the name. Pure: no database, no React.
 */
export interface StandardMedley {
  /** The two works' slugs, in the order the name gives them. */
  slugs: readonly [string, string];
}

export const STANDARD_MEDLEYS: readonly StandardMedley[] = [
  { slugs: ["peggy-o", "dire-wolf"] },
  { slugs: ["scarlet-begonias", "sunshine-daydream"] },
  { slugs: ["mister-charlie", "easy-wind"] },
];

/** The standard medley a work belongs to, by its slug, or null. */
export function medleyOf(slug: string | null): StandardMedley | null {
  if (!slug) return null;
  return STANDARD_MEDLEYS.find((medley) => medley.slugs.includes(slug)) ?? null;
}
