/**
 * The views of the show page and their addresses (user, 2026-12-01; renamed in round 3, HSA-381;
 * renamed again for the Complete view build, HSA-567). The plain address is the Complete view, the
 * only one search engines index. `?view=verbose` (one row per segment) and `?view=sources` are the
 * other two. Old view names answer one 301 (`renamedView`, in `src/proxy.ts`). Pure: no database,
 * no React.
 */
import { publicHref } from "@/lib/record-links";
import { periodPath, yearPeriod } from "@/lib/shows/period";

export type ShowView = "complete" | "verbose" | "sources";

/** The view at the plain address. */
export const DEFAULT_SHOW_VIEW: ShowView = "complete";

/** The one list of views: their order, labels and what each gives (the hint line of the tabs). */
export const SHOW_VIEWS: readonly { view: ShowView; label: string; gives: string; curatorOnly: boolean }[] = [
  { view: "complete", label: "Complete", gives: "the setlist and the show", curatorOnly: false },
  { view: "verbose", label: "Verbose", gives: "every row", curatorOnly: false },
  // Only a signed-in curator sees the Sources view, its tab and its link (HSA-419).
  { view: "sources", label: "Sources", gives: "each claim", curatorOnly: true },
];

/** The hint of one view: "Verbose: every row". */
export function showViewHint(item: { label: string; gives: string }): string {
  return `${item.label}: ${item.gives}`;
}

/** The hint line beside the tabs for a signed-out reader: "Complete: the setlist and the show · Verbose: every row". */
export const SHOW_VIEWS_HINT = SHOW_VIEWS.filter((item) => !item.curatorOnly).map(showViewHint).join(" · ");

/** The view a `?view=` value asks for. Any other value is the Complete view. */
export function showViewOf(value: string | string[] | undefined): ShowView {
  return value === "verbose" || value === "sources" ? value : DEFAULT_SHOW_VIEW;
}

/**
 * The view that an old `?view=` value now has, or null when the value needs no redirect.
 * `details` (round 2) and `complete` (round 3) named the per-row table, now the Verbose view; but
 * "Complete" is now the default view's name, so `?view=complete` opens it, at the plain address,
 * as the old `?view=compact` does (HSA-567).
 */
export function renamedView(value: string | null): ShowView | null {
  if (value === "details") return "verbose";
  return value === "compact" || value === "complete" ? DEFAULT_SHOW_VIEW : null;
}

/** The `?view=` value of a view, or null for the view at the plain address. */
export function viewParam(view: ShowView): string | null {
  return view === DEFAULT_SHOW_VIEW ? null : view;
}

/** The address of one view, from the show's plain address. The Complete view is the plain address. */
export function viewAddress(plain: string, view: ShowView): string {
  const param = viewParam(view);
  return param ? `${plain}?view=${param}` : plain;
}

/** The address of one view of a show page. */
export function showViewHref(slug: string, view: ShowView): string {
  return viewAddress(publicHref("Show", slug) ?? "/", view);
}

/**
 * The steps above a show page: the shows index, then the show's year page when the year is known.
 * The page draws them (`Breadcrumbs`) and its `BreadcrumbList` reads the same steps.
 */
export function showCrumbs(year: number | null): { name: string; path: string }[] {
  return [{ name: "Shows", path: "/shows" }, ...(year === null ? [] : [{ name: String(year), path: periodPath(yearPeriod(year)) }])];
}
