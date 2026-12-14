import type { ReactNode } from "react";
import { Pane } from "@/components/admin/pane";

// Static class names, so Tailwind finds them. List 320 px on an iPad, 340 px from 1400 px, 360 px
// from 1800 px. The third column of 340 px shows from 1800 px.
const GRID = {
  record: "grid-cols-1",
  list: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]",
  side: "min-[1800px]:grid-cols-[minmax(0,1fr)_21.25rem]",
  both: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)_21.25rem]",
} as const;

/**
 * The grid of the panes: the optional list, the record and an optional side column. Each pane
 * scrolls on its own. A record of an index has no list beside it (HSA-502): its index opens full
 * width, and so does the record. The settings, the lists and the changes keep their list pane.
 */
export function PaneGrid({ list, side, children }: { list?: ReactNode; side?: ReactNode; children: ReactNode }) {
  const grid = list ? (side ? GRID.both : GRID.list) : side ? GRID.side : GRID.record;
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
