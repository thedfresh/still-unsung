"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PaneGrid } from "@/components/admin/pane-grid";
import { usePaneFold } from "@/components/admin/pane-fold";

/** The lyrics editor's address, `/admin/works/<id>/lyrics`: the one record page that needs the full width. */
const isLyricsPath = (pathname: string) => /^\/admin\/[^/]+\/[^/]+\/lyrics$/.test(pathname);

/**
 * The panes of a catalogue kind (HSA-435). On the lyrics route the list is a strip of 44 px, so
 * the lyrics editor has the width (design decision 3). The strip is the same as the shows' (see
 * `PaneGrid`): it opens the list over the editor. The list stays mounted, so its search, page and
 * scroll hold; the next page folds it again.
 */
export function CataloguePanes({ list, children }: { list: ReactNode; children: ReactNode }) {
  const fold = usePaneFold(isLyricsPath(usePathname()), false);
  return (
    <PaneGrid fold={fold} list={list}>
      {children}
    </PaneGrid>
  );
}
