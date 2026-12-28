/**
 * The view of the Recent updates page (HSA-655; data-model items 217, 218 and 220): the types of
 * change it shows, in their order, which list their shows and which show a count, and the two
 * filters in the address (contents and a date range). Pure: no database, no React. The rows come
 * from `src/lib/data/updates/` (HSA-652); the reader is `src/lib/data/public/recent-updates.ts`.
 */

/** The page's address (proposed in HSA-655; the user confirms it on staging). */
export const UPDATES_PATH = "/updates";

/** The five types that list their shows, each show linked, in the page's order (item 217). */
export const LISTED_KINDS = ["NEW_DATE", "NEW_SETLIST", "SETLIST_CORRECTION", "DATE_VENUE_CORRECTION", "RECORDING_ADDED"] as const;

/** The five types that show a count only, in the page's order (items 217 and 218). */
export const COUNTED_KINDS = ["START_TIME", "WHO_PLAYED", "SHOW_NOTES", "SONG_CREDITS", "SOURCES"] as const;

/** A type of change: the schema's `UpdateKind`, which the data layer checks against this list. */
export type UpdateKind = (typeof LISTED_KINDS)[number] | (typeof COUNTED_KINDS)[number];

/** Every type, in the page's order: the listed types first, then the counted types. */
export const UPDATE_KINDS: readonly UpdateKind[] = [...LISTED_KINDS, ...COUNTED_KINDS];

/** True for a type that lists its shows; false for a type that shows a count. */
export function isListedKind(kind: UpdateKind): boolean {
  return (LISTED_KINDS as readonly UpdateKind[]).includes(kind);
}

/** The value of each type in the address: `?type=setlist-corrections`. */
export const KIND_KEYS: Readonly<Record<UpdateKind, string>> = {
  NEW_DATE: "new-dates",
  NEW_SETLIST: "new-setlists",
  SETLIST_CORRECTION: "setlist-corrections",
  DATE_VENUE_CORRECTION: "date-venue-corrections",
  RECORDING_ADDED: "recordings",
  START_TIME: "start-times",
  WHO_PLAYED: "who-played",
  SHOW_NOTES: "show-notes",
  SONG_CREDITS: "song-credits",
  SOURCES: "sources",
};

/** The date ranges of the page, in days (user, 2026-12-27). The first is the default. */
export const UPDATE_RANGES = [7, 30, 90] as const;
export type UpdateRange = (typeof UPDATE_RANGES)[number];

/** The query keys of the two filters. */
export const TYPE_KEY = "type";
export const DAYS_KEY = "days";

/** What the page shows: one type or every type ("all"), over the last `days` days. */
export interface UpdatesView {
  kind: UpdateKind | "all";
  days: UpdateRange;
}

/** The view a page opens on: every type, the last 7 days (proposed in HSA-200). */
export const DEFAULT_VIEW: UpdatesView = { kind: "all", days: UPDATE_RANGES[0] };

type Query = URLSearchParams | Record<string, string | string[] | undefined>;

function valueOf(query: Query, key: string): string | undefined {
  const value = query instanceof URLSearchParams ? (query.get(key) ?? undefined) : query[key];
  return Array.isArray(value) ? value[0] : value;
}

/** The view an address asks for. An unknown type or range gives the default for that filter. */
export function updatesViewOf(query: Query): UpdatesView {
  const typeValue = valueOf(query, TYPE_KEY);
  const kind = UPDATE_KINDS.find((one) => KIND_KEYS[one] === typeValue) ?? "all";
  const daysValue = Number(valueOf(query, DAYS_KEY));
  const days = UPDATE_RANGES.find((one) => one === daysValue) ?? DEFAULT_VIEW.days;
  return { kind, days };
}

/** True for the view the page opens on: the only one that search engines index. */
export function isDefaultView(view: UpdatesView): boolean {
  return view.kind === DEFAULT_VIEW.kind && view.days === DEFAULT_VIEW.days;
}

/** The address of a view: the plain path for the default, and only the keys that differ from it. */
export function updatesHref(view: UpdatesView): string {
  const params = new URLSearchParams();
  if (view.kind !== "all") params.set(TYPE_KEY, KIND_KEYS[view.kind]);
  if (view.days !== DEFAULT_VIEW.days) params.set(DAYS_KEY, String(view.days));
  const query = params.toString();
  return query ? `${UPDATES_PATH}?${query}` : UPDATES_PATH;
}

/** The types a view shows, in the page's order. */
export function kindsOf(view: UpdatesView): readonly UpdateKind[] {
  return view.kind === "all" ? UPDATE_KINDS : [view.kind];
}

/** The first moment of a view's range: `days` whole days before `now`. */
export function rangeStart(view: UpdatesView, now: Date): Date {
  return new Date(now.getTime() - view.days * 24 * 60 * 60 * 1000);
}
