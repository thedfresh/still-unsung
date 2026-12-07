"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PaneGrid } from "@/components/admin/pane-grid";
import { usePaneFold } from "@/components/admin/pane-fold";

/** A show's address, `/admin/shows/<id>`: the record pane holds a show, so the list folds below 1800 px. */
const isShowPath = (pathname: string) => /^\/admin\/shows\/\d+$/.test(pathname);

/**
 * The panes of the shows (HSA-439). With a show open, the list is a strip of 44 px below 1800 px,
 * so the editor has the width; from 1800 px it stays open beside the show. The strip is the same
 * as the catalogue's (see `PaneGrid`).
 */
export function ShowPanes({ list, children }: { list: ReactNode; children: ReactNode }) {
  const fold = usePaneFold(isShowPath(usePathname()), true);
  return (
    <PaneGrid fold={fold} list={list}>
      {children}
    </PaneGrid>
  );
}
