/**
 * The two tabs of a band page (HSA-675; plan log, 2026-12-30, "One design: the main pages share
 * one set of parts"): "Shows", the list of dates, at the band's own address; "Full setlists", the
 * same shows as rows with their setlists, at `?view=setlists`. Each tab has its own address; the
 * setlists tab's canonical link is the band's page.
 */

export const BAND_VIEWS = ["dates", "setlists"] as const;

export type BandView = (typeof BAND_VIEWS)[number];

/** The query key of the tab. */
export const BAND_VIEW_KEY = "view";

/** Each tab's name. */
export const BAND_VIEW_LABELS: Record<BandView, string> = { dates: "Shows", setlists: "Full setlists" };

/** The tab an address asks for: `?view=setlists`, else the list of dates. Any other value is the list of dates. */
export function bandViewOf(query: URLSearchParams | Record<string, string | string[] | undefined>): BandView {
  const value = query instanceof URLSearchParams ? query.get(BAND_VIEW_KEY) : query[BAND_VIEW_KEY];
  const first = Array.isArray(value) ? value[0] : value;
  return first === "setlists" ? "setlists" : "dates";
}

/** The address of a tab of the band page at `path`. */
export function bandViewHref(path: string, view: BandView): string {
  return view === "dates" ? path : `${path}?${BAND_VIEW_KEY}=${view}`;
}
