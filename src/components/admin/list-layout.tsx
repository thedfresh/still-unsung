import { Suspense, type ReactNode } from "react";
import { PaneGrid } from "@/components/admin/pane-grid";

/**
 * A layout that keeps one list pane beside the pages of a tab (the lists, HSA-435; the previews and
 * drafts, HSA-438). `pane` is an async component that checks the sign-in before it reads, because a
 * layout is not a gate. The list stays while the user opens one record after another.
 */
export function ListLayout({ pane, children }: { pane: ReactNode; children: ReactNode }) {
  return <PaneGrid list={<Suspense fallback={<p className="p-4">Loading…</p>}>{pane}</Suspense>}>{children}</PaneGrid>;
}
