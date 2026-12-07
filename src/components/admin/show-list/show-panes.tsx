"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";

/** A show's address, `/admin/shows/<id>`: the record pane holds a show, so the list folds below 1800 px. */
const isShowPath = (pathname: string) => /^\/admin\/shows\/\d+$/.test(pathname);

// Static class names, so Tailwind finds them. Open list: 320 px on an iPad, 340 px from 1400 px, 360 px
// from 1800 px (as in the catalogue). Folded: a strip of 44 px from 900 px; from 1800 px the list is open again.
const OPEN_GRID = "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]";
const FOLDED_GRID = "split:grid-cols-[2.75rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]";

/**
 * The panes of the shows (HSA-439). With a show open, the list folds to a strip of 44 px below
 * 1800 px, so the editor has the width. The strip opens the list over the editor (stacked above it
 * on a narrow screen) and closes it again. The list stays mounted, so its search, page and scroll
 * hold. Picking a row of the open list closes it, as the next page is another show.
 */
export function ShowPanes({ list, children }: { list: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const foldable = isShowPath(pathname);
  const open = openOn === pathname;
  return (
    <div className={`grid min-h-0 flex-1 split:grid-rows-[minmax(0,1fr)] ${foldable ? FOLDED_GRID : OPEN_GRID}`}>
      <aside
        aria-label="List"
        tabIndex={0}
        className={`relative min-h-0 min-w-0 border-b border-line bg-surface split:border-b-0 split:border-r ${foldable ? "split:overflow-visible min-[1800px]:overflow-y-auto" : "split:overflow-y-auto"}`}
      >
        {foldable ? (
          <div className="flex justify-center p-1 min-[1800px]:hidden">
            <button
              type="button"
              className={BUTTON_CLASS.secondary}
              aria-expanded={open}
              aria-label={open ? "Hide the list" : "Show the list"}
              onClick={() => setOpenOn(open ? null : pathname)}
            >
              <span aria-hidden="true">{open ? "×" : "☰"}</span>
            </button>
          </div>
        ) : null}
        {/* Open below 1800 px, the list lies over the editor from 900 px. */}
        <div
          className={
            foldable
              ? open
                ? "bg-surface split:absolute split:top-[3.25rem] split:bottom-0 split:left-0 split:z-30 split:w-80 split:overflow-y-auto split:border-r-2 split:border-ink split:shadow-raised min-[1800px]:static min-[1800px]:w-auto min-[1800px]:border-r-0 min-[1800px]:shadow-none"
                : "max-[1799px]:hidden"
              : undefined
          }
        >
          {list}
        </div>
      </aside>
      {children}
    </div>
  );
}
