"use client";

import { newKey, numberSegments, type DraftSet } from "@/lib/shows/draft";
import { segmentNameWords } from "@/lib/data/wording";
import { deletedRuns, liveSets } from "@/lib/shows/draft-moves";
import { addBlankRow } from "@/lib/shows/draft-rows";
import type { Placement } from "@/lib/shows/edit-edits";
import type { ProposedRow } from "@/lib/shows/proposal-marks";
import { proposedClass, ProposedWord, useEditor } from "./editor-context";
import { DeletedStrip } from "./row-bars";
import { useRowTools } from "./row-tools";
import { SegmentRow } from "./segment-row";

/**
 * The "+" between two rows, and after the last row (HSA-349). It takes no height: the "+" sits
 * in the left gutter, on the boundary and clear of every row, so it covers no row edge. It shows
 * on hover or focus, with a line where the new row will go.
 */
function InsertGap({ setKey, where, label }: { setKey: string; where: Placement; label: string }) {
  const { doc, update, pending, focus } = useEditor();
  return (
    <li className="group relative z-10 h-0 list-none">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-0.5 -translate-y-1/2 bg-gold-darker opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" />
      <button
        type="button"
        disabled={pending}
        aria-label={label}
        className="absolute -left-7 top-0 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-control border border-transparent text-muted opacity-0 hover:border-ink hover:bg-surface hover:text-ink focus-visible:border-ink focus-visible:text-ink focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100"
        onClick={() => {
          focus.request(newKey(doc, "seg").key);
          update((d) => addBlankRow(d, setKey, where));
        }}
      >
        <span aria-hidden="true">+</span>
      </button>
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
 * The rows of one set, with a "+" before each row and after the last. Deleted rows show as strips
 * in their places (HSA-356). The rows an open proposal adds show between them, by sort key.
 */
export function SetRows({ set }: { set: DraftSet }) {
  const { together } = useRowTools();
  const { doc, proposed } = useEditor();
  const setNumber = liveSets(doc).findIndex((one) => one.key === set.key) + 1;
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
    <ol className="flex flex-col pl-7">
      {set.segments.map((segment) => {
        if (segment.removed) {
          const run = strips.get(segment.key);
          return run ? <DeletedStrip key={segment.key} run={run} /> : null;
        }
        const info = numbers.get(segment.key);
        const at = live.indexOf(segment);
        const name = segmentNameWords(info?.number ?? "", segment.workLabel, setNumber);
        return [
          ...offeredBefore(segment.sortKey).map((row) => <ProposedRowLine key={row.key} row={row} />),
          <InsertGap key={`gap-${segment.key}`} setKey={set.key} where={{ kind: "before", key: segment.key }} label={`Insert a row before ${name}`} />,
          <SegmentRow
            key={segment.key}
            setKey={set.key}
            segment={segment}
            number={info?.number ?? ""}
            inSegue={segment.values.joinsNext || (at > 0 && live[at - 1].values.joinsNext)}
          />,
        ];
      })}
      {offered.map((row) => (
        <ProposedRowLine key={row.key} row={row} />
      ))}
      {live.length > 0 ? <InsertGap key="gap-end" setKey={set.key} where={{ kind: "end" }} label="Insert a row at the end of the set" /> : null}
    </ol>
  );
}
