"use client";

import { newKey, numberSegments, type DraftSegment, type DraftSet } from "@/lib/shows/draft";
import { isRemovedHead, restoreRow } from "@/lib/shows/draft-moves";
import { addBlankRow } from "@/lib/shows/draft-rows";
import type { Placement } from "@/lib/shows/edit-edits";
import { BUTTON, MarkWord, SECTION_CARD, useEditor } from "./editor-context";
import { SegmentRow, segmentName } from "./segment-row";

/**
 * A small "+" in the left margin between two rows, and after the last row. It is faint until it
 * is hovered or focused. Then a line shows where the new row will go.
 */
function InsertGap({ setKey, where, label }: { setKey: string; where: Placement; label: string }) {
  const { doc, update, pending, focus } = useEditor();
  return (
    <li className="group relative h-6 list-none">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-gold-darker opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" />
      <button
        type="button"
        disabled={pending}
        aria-label={label}
        className="absolute left-0 top-0 inline-flex size-6 items-center justify-center rounded-control border border-transparent text-muted hover:border-ink hover:bg-surface hover:text-ink focus-visible:border-ink focus-visible:text-ink"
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

/** A stored row that the user deleted: one line, with a Restore button. */
function RemovedRow({ segment }: { segment: DraftSegment }) {
  const { update, pending, marks } = useEditor();
  const title = segment.workLabel ?? "a row";
  return (
    <li id={`segment-${segment.key}`} className="list-none">
      <div className={`${SECTION_CARD} flex flex-wrap items-center gap-2 border-l-4 border-l-danger`}>
        <MarkWord kind={marks.get(segment.key) ?? "removed"} />
        <span className="line-through">{title}</span>
        <button type="button" disabled={pending} className={BUTTON} aria-label={`Restore ${title}`} onClick={() => update((d) => restoreRow(d, segment.key))}>
          Restore
        </button>
      </div>
    </li>
  );
}

/** The rows of one set, with a "+" before each row and after the last. */
export function SetRows({ set }: { set: DraftSet }) {
  const numbers = numberSegments(set.segments);
  const visible = set.segments.filter((s) => !s.removed || isRemovedHead(set.segments, s));
  const live = set.segments.filter((s) => !s.removed);
  return (
    <ol className="flex flex-col">
      {visible.map((segment) => {
        if (segment.removed) return <RemovedRow key={segment.key} segment={segment} />;
        const info = numbers.get(segment.key);
        const at = live.indexOf(segment);
        const name = segmentName(info?.number ?? "", segment.workLabel);
        return [
          <InsertGap key={`gap-${segment.key}`} setKey={set.key} where={{ kind: "before", key: segment.key }} label={`Insert a row before ${name}`} />,
          <SegmentRow
            key={segment.key}
            setKey={set.key}
            segment={segment}
            number={info?.number ?? ""}
            depth={info?.depth ?? 0}
            inSegue={segment.values.joinsNext || (at > 0 && live[at - 1].values.joinsNext)}
          />,
        ];
      })}
      {live.length > 0 ? <InsertGap key="gap-end" setKey={set.key} where={{ kind: "end" }} label="Insert a row at the end of the set" /> : null}
    </ol>
  );
}
