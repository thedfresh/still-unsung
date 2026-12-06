import { bandGroup, type BandGroup, type GroupedBand } from "@/lib/band-group";

/**
 * The six band themes, as on the old site (`lib/config/bands.ts` in the planning repo). Each is one
 * CSS class in globals.css, named `band-<slug>`. "Guest Appearances" and "Ad Hoc Bands" are not
 * bands in the data: they are the themes for groups of bands (HSA-182).
 */
export const BAND_THEMES = [
  { slug: "robert-hunter", name: "Robert Hunter" },
  { slug: "roadhog", name: "Roadhog" },
  { slug: "comfort", name: "Comfort" },
  { slug: "dinosaurs", name: "Dinosaurs" },
  { slug: "guest-appearances", name: "Guest Appearances" },
  { slug: "ad-hoc", name: "Ad Hoc Bands" },
] as const;

/** The fields of a band record that choose its theme. */
export type ThemedBand = GroupedBand;

/** The theme class for a band record: `band-` and its group (`bandGroup`, `band-group.ts`). */
export function bandThemeClass(band: ThemedBand | null | undefined): string {
  return groupThemeClass(bandGroup(band));
}

/** The theme class of one band group: `band-` and the group, as the homepage's band tiles use it. */
export function groupThemeClass(group: BandGroup): string {
  return `band-${group}`;
}
