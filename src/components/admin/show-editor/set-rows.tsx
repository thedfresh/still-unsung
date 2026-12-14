"use client";

import { numberSegments, type DraftSet } from "@/lib/shows/draft";
import { deletedRuns } from "@/lib/shows/draft-moves";
import type { ProposedRow } from "@/lib/shows/proposal-marks";
import { proposedClass, ProposedWord, useEditor } from "./editor-context";
import { DeletedStrip } from "./row-bars";
import { useRowTools } from "./row-tools";
import { SegmentRow } from "./segment-row";

/**
 * A segue that is on (HSA-503): `>` between the two rows, as on the public setlist. It takes no
 * height: it sits in the left gutter, on the line between the rows. The row says it in words for a
 * screen reader.
 */
function SegueMark() {
  return (
    <li aria-hidden="true" data-testid="segue-mark" className="relative z-10 h-0 list-none">
      <span className="absolute -left-5 top-0 inline-flex h-5 w-4 -translate-y-1/2 items-center justify-center text-base font-bold leading-none text-gold-darker">&gt;</span>
    </li>
  );
}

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
 * The rows of one set, with `>` between two rows of a segue. Deleted rows show as strips in their
 * places (HSA-356). The rows an open proposal adds show between them, by sort key.
 */
export function SetRows({ set }: { set: DraftSet }) {
  const { together } = useRowTools();
  const { proposed } = useEditor();
  const numbers = numberSegments(set.segments);
  const live = set.segments.filter((s) => !s.removed);
  const strips = deletedRuns(set, together);
  const offered = [...(proposed.rows.get(set.key) ?? [])];
  // The proposed rows that sort before a row; the stored sort keys compare in byte order.
  const offeredBefore = (sortKey: string) => {
    const at = offered.findIndex((row) => row.sortKey >= sortKey);
    return offered.splice(0, at === -1 ? offered.length : at);
  };
  return (
    <ol className="flex flex-col pl-6">
      {/* One flat list keyed by record (HSA-528): a moved row keeps its component, so its focus stays. */}
      {set.segments.flatMap((segment) => {
        if (segment.removed) {
          const run = strips.get(segment.key);
          return run ? [<DeletedStrip key={segment.key} run={run} />] : [];
        }
        const at = live.indexOf(segment);
        return [
          ...offeredBefore(segment.sortKey).map((row) => <ProposedRowLine key={row.key} row={row} />),
          at > 0 && live[at - 1].values.joinsNext ? <SegueMark key={`segue-${segment.key}`} /> : null,
          <SegmentRow key={segment.key} setKey={set.key} segment={segment} number={numbers.get(segment.key)?.number ?? ""} />,
        ];
      })}
      {offered.map((row) => (
        <ProposedRowLine key={row.key} row={row} />
      ))}
    </ol>
  );
}
