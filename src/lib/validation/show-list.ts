import { z } from "zod";
import { parseBandGroup, type BandGroup } from "@/lib/band-group";
import { pageParam, parseQuery, searchParam, type SearchParams } from "@/lib/lists/query";
import { isKindKey, kindsOfOldAddress, parseKinds, type KindKey } from "@/lib/shows/show-kinds";

const text = searchParam;

/**
 * The query string of the public show list (A2.1 to A2.7, HSA-251). A bad value falls back to the
 * default. `band` may be given more than once (several chips); it is read apart, by
 * `parseShowListQuery`, with the switches and the year boxes (HSA-584).
 */
export const showListParamsSchema = z.object({
  /** A year, month, date or range, as in the period addresses: "1978", "1978-05", "1978--1980". Any other text stays: the page says it cannot read it (HSA-674). */
  date: text,
  /** A month and day of any year, "05-13": the shows on this day. Any other text stays, as for `date`. */
  on: text,
  /** A place's slug, or part of a place name: a venue, a town, a region or a country (`pickedRecords`). */
  place: text,
  /** "band:" or "person:" and the slug, or part of a band's or a person's name. */
  who: text,
  /** A song's slug, or part of its title or of one of its other names. */
  song: text,
  /** "1": also list the shows that do not count (canceled, spurious, a studio date). */
  all: z.string().catch("").transform((value) => value === "1"),
  page: pageParam,
});

export type ShowListQuery = z.infer<typeof showListParamsSchema> & {
  /** The band groups chosen (`robert-hunter`, `roadhog`, `comfort`, `dinosaurs`, `ad-hoc`, `guest-appearances`). */
  band: BandGroup[];
  /**
   * The kinds of show ticked (`kind=concerts&kind=studio`, HSA-593); none means every kind. An
   * address with no `kind` reads the old keys (`studio`, `interviews`, `spoken`: "out" or "only").
   */
  kind: KindKey[];
  /** Only the shows with a public recording (`rec=1`). */
  rec: boolean;
  /** Only the shows with a known setlist: a public segment (`setlist=1`). */
  setlist: boolean;
  /** The `band` and `kind` values the list does not know, each as in the address ("band=nonsense"): the page says so (HSA-674). */
  unread: string[];
};

/**
 * Every key `parseShowListQuery` reads: the schema's, the band groups, the kinds and their old
 * keys (HSA-592), the switches and the Years boxes. A key not in this list is not the list's.
 */
export const SHOW_LIST_KEYS: readonly string[] = [...Object.keys(showListParamsSchema.shape), "band", "kind", "studio", "interviews", "spoken", "rec", "setlist", "from", "to"];

/** The first and the last year of the listed shows: the ends of the Years panel. */
export interface YearSpan {
  first: number;
  last: number;
}

/** Every value of a key, in the order given. */
function valuesOf(params: SearchParams, key: string): string[] {
  const raw = params[key];
  return Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
}

/**
 * A switch: its last value decides. A form with no JavaScript sends a hidden "0" before the check
 * box's "1", so a switch that is on by default can be turned off: "0" alone is off, "0" then "1" is on.
 */
function switchOf(params: SearchParams, key: string, fallback: boolean): boolean {
  const last = valuesOf(params, key).at(-1)?.trim();
  if (last === "1") return true;
  if (last === "0") return false;
  return fallback;
}

/** A year typed in a Years box, or null. */
function yearOf(params: SearchParams, key: string): number | null {
  const text = valuesOf(params, key).at(-1)?.trim() ?? "";
  return /^\d{4}$/.test(text) ? Number(text) : null;
}

/**
 * The Years panel's From and To boxes as a `date` range (HSA-584): "1976--1984". The range keeps
 * its "--" when both ends are one year, so the list stays the list and does not go to the year page.
 * An empty box takes the end of `span`; a range that covers the whole span is no filter. With no
 * span known, an empty box takes the other box's year. Empty when neither box holds a year.
 */
export function yearsDate(from: number | null, to: number | null, span?: YearSpan): string {
  const range = yearsChosen(from, to, span);
  return range ? `${range.from}--${range.to}` : "";
}

/** The years the From and To boxes choose, by the rules of `yearsDate`; null for no filter. */
export function yearsChosen(from: number | null, to: number | null, span?: YearSpan): { from: number; to: number } | null {
  if (from === null && to === null) return null;
  let low = from ?? span?.first ?? to ?? 0;
  let high = to ?? span?.last ?? from ?? 0;
  if (low > high) [low, high] = [high, low];
  if (span && low <= span.first && high >= span.last) return null;
  return { from: low, to: high };
}

/** True when the address holds a Years box: the boxes need the span of the years to read (`yearsDate`). */
export function hasYearBoxes(params: SearchParams): boolean {
  return yearOf(params, "from") !== null || yearOf(params, "to") !== null;
}

/** The values of `band` or `kind` that the list does not know, as "band=nonsense". */
function unreadValues(params: SearchParams, key: "band" | "kind", known: (value: string) => boolean): string[] {
  const values = valuesOf(params, key).map((value) => value.trim());
  return [...new Set(values.filter((value) => value !== "" && !known(value)))].map((value) => `${key}=${value}`);
}

/** The ticked kinds: the `kind` values, else the old keys of HSA-592. */
function kindOf(params: SearchParams): KindKey[] {
  const values = valuesOf(params, "kind");
  if (values.length > 0) return parseKinds(values);
  return kindsOfOldAddress({ studio: valuesOf(params, "studio").at(-1), interviews: valuesOf(params, "interviews").at(-1), spoken: valuesOf(params, "spoken").at(-1) });
}

/**
 * Parse the show list's `searchParams`. A band value that is not one of the six groups, or a kind
 * that is not one of the four, goes to `unread`: no show matches it, and the page says so.
 * The Years boxes (`from`, `to`, sent by the form with no JavaScript) replace `date`.
 */
export function parseShowListQuery(params: SearchParams, span?: YearSpan): ShowListQuery {
  const band = [...new Set(valuesOf(params, "band").map((value) => parseBandGroup(value.trim())).filter((group): group is BandGroup => group !== null))];
  const query = parseQuery(showListParamsSchema, params);
  const date = hasYearBoxes(params) ? yearsDate(yearOf(params, "from"), yearOf(params, "to"), span) : query.date;
  return {
    ...query,
    date,
    band,
    kind: kindOf(params),
    rec: switchOf(params, "rec", false),
    setlist: switchOf(params, "setlist", false),
    unread: [...unreadValues(params, "band", (value) => parseBandGroup(value) !== null), ...unreadValues(params, "kind", isKindKey)],
  };
}
