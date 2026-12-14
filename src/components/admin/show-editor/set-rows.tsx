"use client";

import { numberSegments, type DraftSet } from "@/lib/shows/draft";
import { deletedRuns } from "@/lib/shows/draft-moves";
import type { ProposedRow } from "@/lib/shows/proposal-marks";
import { proposedClass, ProposedWord, useEditor } from "./editor-context";
import { DeletedStrip } from "./row-bars";
import { useRowTools } from "./row-tools";
import { SegmentRow } from "./segment-row";

/** HSA-232: a row an agent's proposal adds, in its place while the proposal drawer is open. Nothing here edits it. */
function ProposedRowLine({ row }: { row: ProposedRow }) {
  return (
    <li className="list-none">
      <p className={`flex min-h-[34px] items-center gap-2 rounded-card border border-dashed border-proposed bg-paper px-2 ${proposedClass("new")}`}>
        <ProposedWord kind="new" />
        <span>{row.label}</span>
      </p>
    </li>
  );
}

/**
 * The rows of one set; each row's segue switch shows `>` (HSA-533). Deleted rows show as strips in
 * their places (HSA-356). The rows an open proposal adds show between them, by sort key.
 */
export function SetRows({ set }: { set: DraftSet }) {
  const { together } = useRowTools();
  const { proposed } = useEditor();
  const numbers = numberSegments(set.segments);
  const strips = deletedRuns(set, together);
  const offered = [...(proposed.rows.get(set.key) ?? [])];
  // The proposed rows that sort before a row; the stored sort keys compare in byte order.
  const offeredBefore = (sortKey: string) => {
    const at = offered.findIndex((row) => row.sortKey >= sortKey);
    return offered.splice(0, at === -1 ? offered.length : at);
  };
  return (
    <ol className="flex flex-col">
      {/* One flat list keyed by record (HSA-528): a moved row keeps its component, so its focus stays. */}
      {set.segments.flatMap((segment) => {
        if (segment.removed) {
          const run = strips.get(segment.key);
          return run ? [<DeletedStrip key={segment.key} run={run} />] : [];
        }
        return [
          ...offeredBefore(segment.sortKey).map((row) => <ProposedRowLine key={row.key} row={row} />),
          <SegmentRow key={segment.key} setKey={set.key} segment={segment} number={numbers.get(segment.key)?.number ?? ""} />,
        ];
      })}
      {offered.map((row) => (
        <ProposedRowLine key={row.key} row={row} />
      ))}
    </ol>
  );
}
