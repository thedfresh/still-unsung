import { BAND_VIEW_KEY, type BandView } from "@/lib/bands/band-views";
import type { SearchParams } from "@/lib/lists/query";
import { publicHref } from "@/lib/record-links";
import { entrySize } from "@/lib/records/entry-size";
import { parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";
import { PICK_KEYS, type FilterBar, type FilterKey, type LinkFilters } from "./link-filters";
import type { ShowFlags } from "./show-filters";
import { PLAIN_SHOW_LIST } from "./show-list";

/**
 * The filter rows of the record pages (HSA-676; drawings `SanFrancisco`, `ComfortSetlists`): which
 * tab of which page has a row, and its controls. A record's own kind is not a control: the page is
 * fixed on it. A page with a few shows (`entrySize`) has no row. Pure: no database, no React.
 */

/** A place page's row. A town, region or country has it on both tabs, with its venues; a venue on "Full setlists" only. */
export function placeBar(place: { slug: string; isVenue: boolean; totalShows: number }, view: BandView): FilterBar | null {
  if (entrySize(place.totalShows) !== "many" || (place.isVenue && view === "dates")) return null;
  return {
    path: publicHref("Place", place.slug) ?? "/places",
    view,
    record: { kind: "Place", slug: place.slug },
    filters: place.isVenue ? ["dates", "who", "song", "kinds", "setlist", "rec"] : ["dates", "who", "place", "song", "kinds", "setlist", "rec"],
    venues: !place.isVenue,
  };
}

/** A band page's row, on "Full setlists" only. */
export function bandBar(band: { slug: string; totalShows: number }, view: BandView): FilterBar | null {
  if (entrySize(band.totalShows) !== "many" || view === "dates") return null;
  return { path: publicHref("Band", band.slug) ?? "/bands", view, record: { kind: "Band", slug: band.slug }, filters: ["dates", "place", "song", "kinds", "setlist", "rec"] };
}

/** A song page's row (HSA-677; drawings `Ripple`, `RippleSetlists`), on both tabs: the song is fixed, so it has no Song picker. */
export function songBar(work: { slug: string; rows: number }, view: BandView): FilterBar | null {
  if (entrySize(work.rows) !== "many") return null;
  return { path: publicHref("Work", work.slug) ?? "/songs", view, record: { kind: "Work", slug: work.slug }, filters: ["dates", "who", "place", "rec"] };
}

/** The address keys a record page's row can read, its tab too. A page passes over a key its own row does not have. */
export const RECORD_BAR_KEYS: readonly string[] = [BAND_VIEW_KEY, "date", "on", ...PICK_KEYS, "kind", "setlist", "rec"];

/**
 * The filters of a record page's address that its row has. A filter with no control in the row is
 * passed over: a band page reads no `who`, and no record page reads the band groups or `all`.
 */
export function barQuery(bar: FilterBar, params: SearchParams): ShowListQuery {
  const query = parseShowListQuery(params);
  const has = (key: FilterKey) => bar.filters.includes(key);
  return {
    ...PLAIN_SHOW_LIST,
    date: has("dates") ? query.date : "",
    on: has("dates") ? query.on : "",
    who: has("who") ? query.who : "",
    place: has("place") ? query.place : "",
    song: has("song") ? query.song : "",
    kind: has("kinds") ? query.kind : [],
    unread: has("kinds") ? query.unread.filter((text) => text.startsWith("kind=")) : [],
    setlist: has("setlist") && query.setlist,
    rec: has("rec") && query.rec,
  };
}

/** A record page's filter row with the server's filters of its address. */
export interface RecordFilters {
  bar: FilterBar;
  links: LinkFilters;
  /** The shows of the whole archive that pass the server's filters; null when the address has none. */
  passing: ReadonlySet<number> | null;
}

/** A record's shows and their facts that pass the server's filters of its row, in their order. */
export function filteredShows<T extends { id: number }>(shows: { rows: readonly T[]; flags: readonly ShowFlags[] }, filters: RecordFilters | null): { rows: T[]; flags: ShowFlags[] } {
  const passing = filters?.passing;
  if (!passing) return { rows: [...shows.rows], flags: [...shows.flags] };
  return { rows: shows.rows.filter((row) => passing.has(row.id)), flags: shows.flags.filter((flag) => passing.has(flag.id)) };
}
