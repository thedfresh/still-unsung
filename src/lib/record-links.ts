/**
 * One place that knows the address of a record (HSA-186). Every page links a record's name and a
 * count of records through these helpers, so the links are the same everywhere. A record type
 * with no page yet gives `null`; the page shows plain text, and the link follows when the page
 * arrives (docs/CONVENTIONS.md, section 14).
 */
import type { BandGroup } from "@/lib/band-group";
import type { ShowStatusValue } from "@/lib/data/wording/review";

/** The admin path segment of each record type that has an admin page. */
const ADMIN_PATH: Record<string, string> = {
  Show: "shows",
  Work: "works",
  Person: "people",
  Band: "bands",
  Place: "places",
  Source: "sources",
  GuidePage: "guide-pages",
};

/** The admin list of guide pages (HSA-629). A page's editor is `adminHref("GuidePage", id)`. */
export const GUIDE_PAGES_PATH = "/admin/guide-pages";
/** The admin's own view of a guide page as readers will see it, from the kept draft (HSA-57). */
export const guidePreviewHref = (id: number): string => `${GUIDE_PAGES_PATH}/${id}/preview`;

/**
 * The public path of a record. It is `pathFor` of the addresses module (`src/lib/data/addresses/`),
 * the one path builder (HSA-298); this name stays so that the existing links keep working.
 */
export { pathFor as publicHref } from "@/lib/data/addresses/paths";

/** The admin page of a record, or null when its type has none yet. */
export function adminHref(type: string, id: number): string | null {
  const path = ADMIN_PATH[type];
  return path ? `/admin/${path}/${id}` : null;
}

/** The Log tab of the Changes job, open on one change (HSA-438). The log finds the page that holds it. */
export const changeHref = (changesetId: number): string => `/admin/changes?change=${changesetId}`;

/** The lyric page of a work: the admin page of its versions, variants and passages (HSA-369). */
export const lyricsHref = (workId: number): string => `/admin/works/${workId}/lyrics`;

/** The record type of an admin path segment that has a record editor ("works" is Work), or null. */
export function typeOfAdminPath(path: string): string | null {
  return Object.keys(ADMIN_PATH).find((type) => ADMIN_PATH[type] === path) ?? null;
}

/** The filters of the admin shows list that a count of shows can link to. */
export interface ShowsFilter {
  /** Shows at this place and at every place inside it (HSA-185). */
  place?: number;
  /** With `place`: only the shows attached to the place itself. */
  direct?: boolean;
  band?: number;
  /** Shows that have a segment of this work. */
  work?: number;
  /** Shows that carry this name of their place (HSA-245). The list then offers to switch ticked shows to another name. */
  placeName?: number;
  /** Only the shows the public may not see (HSA-404). */
  notPublic?: boolean;
  /** Only the shows with this status: a value of the show status list (HSA-404). */
  status?: ShowStatusValue;
  /** Only the shows of one band group, the Shows index's band chips (HSA-502). */
  group?: BandGroup;
  /** Only the shows of one year, the Shows index's year links (HSA-502). */
  year?: number;
  /** Only the shows with a segment whose words are still to do, the "Words not done" chip (HSA-530). */
  wordsNotDone?: boolean;
  /** Only the shows with no citation on the show or its parts, the "No source" chip (HSA-530). */
  noSource?: boolean;
}

/** The admin shows list with a filter set. This is where a count of shows links to. */
export function showsListHref(filter: ShowsFilter): string {
  const query = new URLSearchParams();
  if (filter.place !== undefined) query.set("place", String(filter.place));
  if (filter.place !== undefined && filter.direct) query.set("direct", "1");
  if (filter.band !== undefined) query.set("band", String(filter.band));
  if (filter.work !== undefined) query.set("work", String(filter.work));
  if (filter.placeName !== undefined) query.set("placeName", String(filter.placeName));
  if (filter.notPublic) query.set("notPublic", "1");
  if (filter.status !== undefined) query.set("status", filter.status);
  if (filter.group !== undefined) query.set("group", filter.group);
  if (filter.year !== undefined) query.set("year", String(filter.year));
  if (filter.wordsNotDone) query.set("wordsNotDone", "1");
  if (filter.noSource) query.set("noSource", "1");
  const text = query.toString();
  return text ? `/admin/shows?${text}` : "/admin/shows";
}
