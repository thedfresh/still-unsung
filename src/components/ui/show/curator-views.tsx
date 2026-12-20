"use client";

import Link from "next/link";
import { useViewerRole } from "@/components/ui/use-viewer-role";
import { SHOW_VIEWS, showViewHint, showViewHref, type ShowView } from "@/lib/shows/show-views";

// The Sources view's tab and hint, for a signed-in curator only (HSA-419). Each is a client
// component with plain props, so each is an island on the plain public server (HSA-607). The
// page holds neither until `/api/viewer` says the viewer is an admin.

/** One tab of the show page's view switch. `current` is the view the page shows. */
export function ViewTab({ slug, view, current }: { slug: string; view: ShowView; current: ShowView }) {
  const item = SHOW_VIEWS.find((candidate) => candidate.view === view);
  if (!item) return null;
  return (
    <Link
      href={showViewHref(slug, item.view)}
      aria-current={item.view === current ? "page" : undefined}
      scroll={false}
      className={`flex-1 rounded-t-card px-2 py-3 text-center font-semibold sm:flex-none sm:px-4.5 ${
        item.view === current ? "bg-paper text-ink shadow-[inset_0_3px_0_var(--band-bar)]" : "text-body hover:bg-paper-tint hover:text-ink"
      }`}
    >
      {item.label}
    </Link>
  );
}

/** The tab of a curator-only view: nothing until the viewer is an admin. */
export function CuratorViewTab({ slug, view, current }: { slug: string; view: ShowView; current: ShowView }) {
  return useViewerRole() === "ADMIN" ? <ViewTab slug={slug} view={view} current={current} /> : null;
}

/** The hint of a curator-only view, for the line beside the tabs: nothing until the viewer is an admin. */
export function CuratorViewHint({ view }: { view: ShowView }) {
  const item = SHOW_VIEWS.find((candidate) => candidate.view === view);
  return useViewerRole() === "ADMIN" && item ? <>{` · ${showViewHint(item)}`}</> : null;
}
