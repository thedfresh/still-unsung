import type { ReactNode } from "react";
import { Pane } from "@/components/admin/pane";

// Static class names, so Tailwind finds them. List 320 px on an iPad, 340 px from 1400 px, 360 px
// from 1800 px. The third column of 340 px shows from 1800 px.
const GRID = {
  record: "grid-cols-1",
  list: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]",
  side: "min-[1800px]:grid-cols-[minmax(0,1fr)_21.25rem]",
  /** The list folded to a strip (HSA-435): the lyrics editor needs the width. */
  folded: "split:grid-cols-[3rem_minmax(0,1fr)]",
  both: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)_21.25rem]",
} as const;

/**
 * The grid of the panes: the optional list, the record and an optional side column. A layout uses
 * it to keep its list pane across the records of one kind (HSA-435).
 */
export function PaneGrid({ list, side, folded = false, children }: { list?: ReactNode; side?: ReactNode; folded?: boolean; children: ReactNode }) {
  const grid = list ? (folded ? GRID.folded : side ? GRID.both : GRID.list) : side ? GRID.side : GRID.record;
  return (
    <div className={`grid min-h-0 flex-1 split:grid-rows-[minmax(0,1fr)] ${grid}`}>
      {list ? (
        <Pane as="aside" label="List" className="border-b border-line bg-surface split:border-b-0 split:border-r">
          {list}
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
