import { bandGroup, type BandGroup, type GroupedBand } from "@/lib/band-group";
// The flag helpers only, not the barrel: this module is in client bundles (DataTable), and the barrel holds the SQL.
import { isShown, type Shown } from "@/lib/data/visibility/filters";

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

/**
 * The classes that mark a grid row with its band: the band's theme and a 4 px left stroke in the
 * band's bar colour (`.band-stripe`, globals.css). Pass the show's own band: one show is one
 * performance, so a show with sets by several bands has one colour. The band's name stays in the
 * row as words; colour is never the only signal. Public grids (`DataTable`) and the admin lists
 * use this one helper.
 */
export function bandStripeClass(band: ThemedBand | null | undefined): string {
  return `${bandThemeClass(band)} band-stripe`;
}

/**
 * The show's own public band, as the fields that choose its colour. Pass the show's band record
 * (with `ENTITY_FLAG` in the select). Null when the show has no band or the band is private: a
 * private band never shows, and the row takes the Ad Hoc colour.
 */
export function showBandTheme(band: (Shown & { slug: string | null; isHunterBand: boolean }) | null | undefined): { slug: string | null; isHunterBand: boolean } | null {
  return isShown(band) ? { slug: band.slug, isHunterBand: band.isHunterBand } : null;
}

/** The theme class of one band group: `band-` and the group, as the homepage's band tiles use it. */
export function groupThemeClass(group: BandGroup): string {
  return `band-${group}`;
}
