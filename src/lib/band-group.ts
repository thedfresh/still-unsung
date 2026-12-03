/**
 * The six band groups (design 2.5 `bandGroup`, question 9a): the one place that maps a band to its
 * group. The group picks the colour theme (`band-theme.ts`) and the show list's band filter.
 *
 * - Robert Hunter (solo), Roadhog, Comfort and Dinosaurs are each their own group, by band;
 * - any other band flagged as a Hunter band, and a show with no band, is Ad Hoc;
 * - a band that is not one of Hunter's is Guest Appearances.
 */
export const BAND_GROUPS = ["robert-hunter", "roadhog", "comfort", "dinosaurs", "ad-hoc", "guest-appearances"] as const;

export type BandGroup = (typeof BAND_GROUPS)[number];

/** The fields of a band record that choose its group. */
export type GroupedBand = { slug?: string | null; isHunterBand?: boolean | null };

/** The groups that are a band of their own, by the band's slug. */
const OWN_GROUPS = new Set<string>(["robert-hunter", "roadhog", "comfort", "dinosaurs"]);

export function bandGroup(band: GroupedBand | null | undefined): BandGroup {
  if (band?.isHunterBand === false) return "guest-appearances";
  const slug = band?.slug;
  return slug && OWN_GROUPS.has(slug) ? (slug as BandGroup) : "ad-hoc";
}

/** Each group as the band filter's chip reads it (architecture P2). */
export const BAND_GROUP_LABELS: Record<BandGroup, string> = {
  "robert-hunter": "Solo",
  roadhog: "Roadhog",
  comfort: "Comfort",
  dinosaurs: "Dinosaurs",
  "ad-hoc": "Ad Hoc",
  "guest-appearances": "Guest Appearances",
};

/** The group a chip value in an address names, or null for any other text. */
export function parseBandGroup(value: string): BandGroup | null {
  return (BAND_GROUPS as readonly string[]).includes(value) ? (value as BandGroup) : null;
}

/**
 * The groups of one show, from its bands. A show with no public band is Ad Hoc, as its theme is
 * (`bandGroup(null)`), so the Ad Hoc filter finds it.
 */
export function groupsOfBands(bands: readonly GroupedBand[]): Set<BandGroup> {
  return bands.length === 0 ? new Set<BandGroup>(["ad-hoc"]) : new Set(bands.map((band) => bandGroup(band)));
}
