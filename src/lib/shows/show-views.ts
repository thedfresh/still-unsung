/**
 * The views of the show page and their addresses (user, 2026-12-01). The plain address is the
 * Show view, the only one search engines index. `?view=details` and `?view=sources` are the
 * other two; until the Sources view is built it shows the Show view. The old `?view=complete` redirects to
 * the plain address (`src/proxy.ts`). Pure: no database, no React.
 */
import { publicHref } from "@/lib/record-links";

export type ShowView = "show" | "details" | "sources";

export const SHOW_VIEWS: readonly { view: ShowView; label: string }[] = [
  { view: "show", label: "Show" },
  { view: "details", label: "Details" },
  { view: "sources", label: "Sources" },
];

/** The view a `?view=` value asks for. Any other value is the Show view. */
export function showViewOf(value: string | string[] | undefined): ShowView {
  return value === "details" || value === "sources" ? value : "show";
}

/** A `?view=` value that is retired and answers with a redirect to the plain address. */
export function isRetiredView(value: string | null): boolean {
  return value === "complete";
}

/** The address of one view of a show page. The Show view is the plain address. */
export function showViewHref(slug: string, view: ShowView): string {
  const plain = publicHref("Show", slug) ?? "/";
  return view === "show" ? plain : `${plain}?view=${view}`;
}
