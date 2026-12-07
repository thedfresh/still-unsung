"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PaneGrid } from "@/components/admin/pane-grid";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";

/** The lyrics editor's address, `/admin/works/<id>/lyrics`: the one record page that needs the full width. */
const isLyricsPath = (pathname: string) => /^\/admin\/[^/]+\/[^/]+\/lyrics$/.test(pathname);

/**
 * The panes of a catalogue kind (HSA-435). On the lyrics route the list folds to a strip from 900
 * px, so the lyrics editor has the width (design decision 3). The list stays mounted, so its
 * search, page and scroll hold. "Show the list" opens it for that page; the next page folds it again.
 */
export function CataloguePanes({ list, children }: { list: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const folded = isLyricsPath(pathname) && openOn !== pathname;
  return (
    <PaneGrid
      folded={folded}
      list={
        <>
          {folded ? (
            <div className="hidden justify-center p-1 split:flex">
              <button type="button" className={BUTTON_CLASS.secondary} aria-expanded={false} aria-label="Show the list" onClick={() => setOpenOn(pathname)}>
                ☰
              </button>
            </div>
          ) : null}
          <div className={folded ? "split:hidden" : undefined}>{list}</div>
        </>
      }
    >
      {children}
    </PaneGrid>
  );
}
