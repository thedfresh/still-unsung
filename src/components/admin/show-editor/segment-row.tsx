"use client";

import { useState } from "react";
import { RecordLink } from "@/components/admin/ui/components";
import type { DraftSegment } from "@/lib/shows/draft";
import { moveSegment, nestSegment, patchSegment, unnestSegment } from "@/lib/shows/draft-ops";
import { adminHref } from "@/lib/record-links";
import { BUTTON, markClass, MarkWord, SECTION_CARD, useEditor } from "./editor-context";
import { SegmentFields } from "./segment-fields";

const DELIVERY_WORDS: Record<string, string> = {
  SUNG: "sung",
  SUNG_A_CAPPELLA: "sung a cappella",
  PLAYED: "played, no words",
  SPOKEN: "spoken",
  RECORDING_PLAYED: "a recording played",
};

/** The one-line name of a segment, for button names. */
export const segmentName = (number: string, workLabel: string | null) => `segment ${number}${workLabel ? ` ${workLabel}` : ""}`;

interface Props {
  setKey: string;
  segment: DraftSegment;
  number: string;
  depth: number;
  firstSibling: boolean;
  lastSibling: boolean;
}

/** One segment of a set: its facts, the move buttons and an inline edit form. Children are indented. */
export function SegmentRow({ setKey, segment, number, depth, firstSibling, lastSibling }: Props) {
  const { update, marks, pending } = useEditor();
  const [editing, setEditing] = useState(false);
  const mark = marks.get(segment.key);
  const name = segmentName(number, segment.workLabel);
  const values = segment.values;
  const facts = [
    values.delivery ? DELIVERY_WORDS[values.delivery] : null,
    values.extent !== "COMPLETE" && values.delivery !== "SPOKEN" ? values.extent.toLowerCase() : null,
    values.delivery !== "SPOKEN" && values.portionNote.trim() ? values.portionNote.trim() : null,
    values.joinsNext ? "runs into the next" : null,
  ].filter(Boolean);
  return (
    <li id={`segment-${segment.key}`} style={{ marginInlineStart: `${depth * 1.25}rem` }} className="list-none">
      <article className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-2`} aria-label={name}>
        <h4 className="text-lg font-semibold">
          {number}.{" "}
          {segment.workLabel ? <RecordLink href={values.workId === null ? null : adminHref("Work", values.workId)}>{segment.workLabel}</RecordLink> : "No work"}
        </h4>
        <MarkWord kind={mark} />
        {facts.length > 0 ? <p>{facts.join("; ")}</p> : null}
        {values.summary.trim() ? <p className="whitespace-pre-wrap">{values.summary.trim()}</p> : null}
        {editing ? (
          <form
            aria-label={`Edit ${name}`}
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              setEditing(false);
            }}
          >
            <SegmentFields
              draft={values}
              onChange={(next) => update((d) => patchSegment(d, setKey, segment.key, { values: next }))}
              workLabel={segment.workLabel}
              onWorkLabel={(label) => update((d) => patchSegment(d, setKey, segment.key, { workLabel: label }))}
            />
            <div className="flex flex-wrap gap-3">
              <button type="submit" className={BUTTON}>
                Done with {name}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} onClick={() => setEditing(true)} aria-label={`Edit ${name}`}>
              Edit
            </button>
            <button type="button" className={BUTTON} disabled={pending || firstSibling} aria-label={`Move up ${name}`} onClick={() => update((d) => moveSegment(d, setKey, segment.key, -1))}>
              Up
            </button>
            <button type="button" className={BUTTON} disabled={pending || lastSibling} aria-label={`Move down ${name}`} onClick={() => update((d) => moveSegment(d, setKey, segment.key, 1))}>
              Down
            </button>
            <button type="button" className={BUTTON} disabled={pending || firstSibling} aria-label={`Nest ${name} inside the segment before it`} onClick={() => update((d) => nestSegment(d, setKey, segment.key))}>
              Nest
            </button>
            <button type="button" className={BUTTON} disabled={pending || segment.parentKey === null} aria-label={`Unnest ${name}, out of its container`} onClick={() => update((d) => unnestSegment(d, setKey, segment.key))}>
              Unnest
            </button>
          </div>
        )}
      </article>
    </li>
  );
}
