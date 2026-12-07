import type { ReactNode } from "react";
import { Pane } from "@/components/admin/pane";
import { FOLD_BUTTON_ATTR, FOLD_LIST_ATTR, OVERLAY_Z_CLASS, type PaneFold } from "@/components/admin/pane-fold";

// Static class names, so Tailwind finds them. List 320 px on an iPad, 340 px from 1400 px, 360 px
// from 1800 px. The third column of 340 px shows from 1800 px.
const GRID = {
  record: "grid-cols-1",
  list: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]",
  side: "min-[1800px]:grid-cols-[minmax(0,1fr)_21.25rem]",
  /** The list folded to a strip of 44 px (HSA-435, HSA-439): the editor needs the width. */
  folded: "split:grid-cols-[2.75rem_minmax(0,1fr)]",
  /** The same strip, and the list open again from 1800 px. */
  foldedWide: "split:grid-cols-[2.75rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]",
  both: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)_21.25rem]",
} as const;

const STRIP_BUTTON_CLASS =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-control border-2 border-muted bg-paper px-0 text-small font-semibold text-body transition-colors hover:border-ink hover:bg-surface";

/** The list lies over the record from 900 px (the width of 320 px), and stacks above it on a narrow screen. */
const OVERLAY_OPEN_CLASS = `bg-surface split:absolute split:inset-y-0 split:left-full split:w-80 split:overflow-y-auto split:border-r-2 split:border-ink split:shadow-raised ${OVERLAY_Z_CLASS}`;
const OVERLAY_OPEN_WIDE_CLASS = "min-[1800px]:static min-[1800px]:w-auto min-[1800px]:border-r-0 min-[1800px]:shadow-none";

/**
 * The folded list (HSA-439), the same in the catalogue and the shows: a strip of 44 px with one
 * square button. The button opens the list over the record, and closes it. Closed, the list is
 * hidden; it stays mounted, so its search, page and scroll hold.
 */
function FoldedList({ fold, children }: { fold: PaneFold; children: ReactNode }) {
  const { wide, open } = fold;
  return (
    <div {...{ [FOLD_LIST_ATTR]: "" }} className="contents">
      <div className={`flex justify-center ${wide ? "min-[1800px]:hidden" : ""}`}>
        <button
          {...{ [FOLD_BUTTON_ATTR]: "" }}
          type="button"
          className={STRIP_BUTTON_CLASS}
          aria-expanded={open}
          aria-label={open ? "Hide the list" : "Show the list"}
          onClick={fold.onToggle}
        >
          <span aria-hidden="true">{open ? "×" : "☰"}</span>
        </button>
      </div>
      <div className={open ? `${OVERLAY_OPEN_CLASS} ${wide ? OVERLAY_OPEN_WIDE_CLASS : ""}` : wide ? "max-[1799px]:hidden" : "hidden"}>{children}</div>
    </div>
  );
}

/**
 * The grid of the panes: the optional list, the record and an optional side column. A layout uses
 * it to keep its list pane across the records of one kind (HSA-435). With `fold`, the list is a
 * strip of 44 px that opens over the record (HSA-439).
 */
export function PaneGrid({ list, side, fold, children }: { list?: ReactNode; side?: ReactNode; fold?: PaneFold; children: ReactNode }) {
  const grid = list ? (fold ? (fold.wide ? GRID.foldedWide : GRID.folded) : side ? GRID.both : GRID.list) : side ? GRID.side : GRID.record;
  return (
    <div className={`grid min-h-0 flex-1 split:grid-rows-[minmax(0,1fr)] ${grid}`}>
      {list ? (
        <Pane
          as="aside"
          label="List"
          scroll={fold ? (fold.wide ? "split:overflow-visible min-[1800px]:overflow-y-auto" : "split:overflow-visible") : undefined}
          className={`border-b border-line bg-surface split:border-b-0 split:border-r ${fold ? "relative" : ""}`}
        >
          {fold ? <FoldedList fold={fold}>{list}</FoldedList> : list}
        </Pane>
      ) : null}
      {children}
      {side ? (
        <Pane as="aside" label="History and facts" className="hidden border-l border-line bg-surface min-[1800px]:block">
          {side}
        </Pane>
      ) : null}
    </div>
  );
}
