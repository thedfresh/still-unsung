"use client";

import { useId } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { isTalk, SUMMARY_LIMIT, type SegmentDraft } from "@/lib/shows/edit-edits";
import { CHOICE, CHOICE_INPUT, FIELD, INPUT } from "./editor-context";

/** The editor's delivery choices: short labels, so the row of buttons fits one line (HSA-350). Empty is the work's default. */
export const DELIVERY = [
  ["", "Work default (sung)"],
  ["SUNG", "Sung"],
  ["SUNG_A_CAPPELLA", "A cappella"],
  ["PLAYED", "Played"],
  ["SPOKEN", "Spoken"],
  ["RECORDING_PLAYED", "Recording played"],
] as const;

/** The delivery choices for a work: the first names the work's own default, "Work default (spoken)". */
export function deliveryChoices(workDefault: string | null | undefined): ReadonlyArray<readonly [string, string]> {
  const own = DELIVERY.find(([value]) => value !== "" && value === workDefault);
  if (!own) return DELIVERY;
  return [["", `Work default (${own[1].toLowerCase()})`], ...DELIVERY.slice(1)];
}

export const EXTENT = [
  ["COMPLETE", "Complete"],
  ["PARTIAL", "Partial"],
  ["FRAGMENT", "Fragment"],
  ["ABORTED", "Aborted (stopped and not finished)"],
] as const;

interface Props {
  draft: SegmentDraft;
  onChange: (draft: SegmentDraft) => void;
  /** The label of the picked work. The form keeps it, because the draft holds only the ID. */
  workLabel: string | null;
  onWorkLabel: (label: string | null) => void;
}

/**
 * The fields of a new segment, in the form that adds one. Talk (spoken, with no work) shows no
 * extent or portion. A segment with no work is an unknown song, or talk. A stored row's fields
 * are in its opened row (`SegmentDetails`).
 */
export function SegmentFields({ draft, onChange, workLabel, onWorkLabel }: Props) {
  const id = useId();
  const set = (patch: Partial<SegmentDraft>) => onChange({ ...draft, ...patch });
  const spoken = isTalk(draft);
  return (
    <div className="flex flex-col gap-3">
      <RecordPicker
        kind="work"
        label="Work"
        value={draft.workId === null ? null : { id: draft.workId, label: workLabel ?? "" }}
        emptyText="No work (unknown song, or talk)"
        onChange={(choice) => {
          onWorkLabel(choice?.label ?? null);
          set({ workId: choice?.id ?? null });
        }}
      />
      <label className={FIELD}>
        Delivery
        <select value={draft.delivery} onChange={(e) => set({ delivery: e.target.value })} className={INPUT}>
          {DELIVERY.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {spoken ? null : (
        <>
          <label className={FIELD}>
            Extent
            <select value={draft.extent} onChange={(e) => set({ extent: e.target.value })} className={INPUT}>
              {EXTENT.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={FIELD}>
            Portion note (for example, last verse only)
            <input value={draft.portionNote} onChange={(e) => set({ portionNote: e.target.value })} className={INPUT} />
          </label>
        </>
      )}
      <label className={CHOICE}>
        <input type="checkbox" className={CHOICE_INPUT} checked={draft.joinsNext} onChange={(e) => set({ joinsNext: e.target.checked })} />
        Runs into the next segment (segue)
      </label>
      <label className={FIELD}>
        Summary
        <textarea
          value={draft.summary}
          onChange={(e) => set({ summary: e.target.value })}
          maxLength={SUMMARY_LIMIT}
          rows={3}
          aria-describedby={`${id}-count`}
          className={INPUT}
        />
      </label>
      <p id={`${id}-count`}>
        {draft.summary.trim().length} of {SUMMARY_LIMIT} characters
      </p>
    </div>
  );
}
