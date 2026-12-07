/**
 * The views of the show page and their addresses (user, 2026-12-01; renamed in round 3, HSA-381).
 * The plain address is the Compact view, the only one search engines index. `?view=complete` and
 * `?view=sources` are the other two. The old `?view=details` answers one 301 to `?view=complete`
 * (`src/proxy.ts`). Pure: no database, no React.
 */
import { publicHref } from "@/lib/record-links";
import { periodPath, yearPeriod } from "@/lib/shows/period";

export type ShowView = "compact" | "complete" | "sources";

/** The one list of views: their order, labels and what each gives (the hint line of the tabs). */
export const SHOW_VIEWS: readonly { view: ShowView; label: string; gives: string; curatorOnly: boolean }[] = [
  { view: "compact", label: "Compact", gives: "the setlist", curatorOnly: false },
  { view: "complete", label: "Complete", gives: "every row", curatorOnly: false },
  // Only a signed-in curator sees the Sources view, its tab and its link (HSA-419).
  { view: "sources", label: "Sources", gives: "each claim", curatorOnly: true },
];

/** The hint of one view: "Compact: the setlist". */
export function showViewHint(item: { label: string; gives: string }): string {
  return `${item.label}: ${item.gives}`;
}

/** The hint line beside the tabs for a signed-out reader: "Compact: the setlist · Complete: every row". */
export const SHOW_VIEWS_HINT = SHOW_VIEWS.filter((item) => !item.curatorOnly).map(showViewHint).join(" · ");

/** The view a `?view=` value asks for. Any other value is the Compact view. */
export function showViewOf(value: string | string[] | undefined): ShowView {
  return value === "complete" || value === "sources" ? value : "compact";
}

/** The view that a renamed `?view=` value now has (`details` is now `complete`), or null. */
export function renamedView(value: string | null): ShowView | null {
  return value === "details" ? "complete" : null;
}

/** The address of one view, from the show's plain address. The Compact view is the plain address. */
export function viewAddress(plain: string, view: ShowView): string {
  return view === "compact" ? plain : `${plain}?view=${view}`;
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
