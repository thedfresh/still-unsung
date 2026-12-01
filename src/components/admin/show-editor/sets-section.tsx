"use client";

import { useState } from "react";
import { newKey, numberSegments, type DraftSet } from "@/lib/shows/draft";
import { addBlankRow } from "@/lib/shows/draft-rows";
import { addSegment, addSet, canMove, moveSet, patchSet } from "@/lib/shows/draft-ops";
import { BLANK_SEGMENT, parsePlacement, SUMMARY_LIMIT, type SegmentDraft } from "@/lib/shows/edit-edits";
import { RecordPicker } from "@/components/admin/record-picker";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { canJoinAbove, joinWithAbove, liveSets, restoreSet, setRowKeys } from "@/lib/shows/draft-moves";
import { BUTTON, FIELD, INPUT, markClass, MarkWord, PRIMARY, SECTION_CARD, useEditor } from "./editor-context";
import { DeleteConfirm, SelectionBar, UndoLine } from "./row-bars";
import { RowToolsProvider, useRowTools } from "./row-tools";
import { SegmentFields } from "./segment-fields";
import { segmentName } from "./segment-row";
import { SetRows } from "./set-rows";

function AddSegmentForm({ set, position }: { set: DraftSet; position: number }) {
  const { update, pending, fail } = useEditor();
  const [draft, setDraft] = useState<SegmentDraft>(BLANK_SEGMENT);
  const [workLabel, setWorkLabel] = useState<string | null>(null);
  const [where, setWhere] = useState("end");
  const label = `set ${position}`;
  const numbers = numberSegments(set.segments);
  const nameOf = (key: string, work: string | null) => segmentName(numbers.get(key)?.number ?? "", work);
  return (
    <form
      aria-label={`Add a segment to ${label}`}
      className={`${SECTION_CARD} flex flex-col gap-3`}
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.summary.trim().length > SUMMARY_LIMIT) return fail(`The summary may have at most ${SUMMARY_LIMIT} characters.`);
        update((d) => addSegment(d, set.key, parsePlacement(where), draft, workLabel));
        setDraft(BLANK_SEGMENT);
        setWorkLabel(null);
        setWhere("end");
      }}
    >
      <h4 className="font-semibold">Add a segment to {label}</h4>
      <label className={FIELD}>
        Where
        <select value={where} onChange={(e) => setWhere(e.target.value)} className={INPUT}>
          <option value="end">At the end of the set</option>
          {set.segments.flatMap((segment) => [
            <option key={`after-${segment.key}`} value={`after:${segment.key}`}>
              After {nameOf(segment.key, segment.workLabel)}
            </option>,
            <option key={`inside-${segment.key}`} value={`inside:${segment.key}`}>
              Inside {nameOf(segment.key, segment.workLabel)} (as its last part)
            </option>,
          ])}
        </select>
      </label>
      <SegmentFields draft={draft} onChange={setDraft} workLabel={workLabel} onWorkLabel={setWorkLabel} />
      <button type="submit" disabled={pending} className={`${PRIMARY} self-start`}>
        Add segment to {label}
      </button>
    </form>
  );
}

/** Start typing rows at the end of a set: a new blank row takes the focus. */
function AddRowButton({ set, position }: { set: DraftSet; position: number }) {
  const { doc, update, pending, focus } = useEditor();
  return (
    <button
      type="button"
      disabled={pending}
      className={`${PRIMARY} self-start`}
      onClick={() => {
        focus.request(newKey(doc, "seg").key);
        update((d) => addBlankRow(d, set.key, { kind: "end" }));
      }}
    >
      Add a row to set {position}
    </button>
  );
}

/** A deleted stored set: one line, with a Restore button. */
function RemovedSet({ set }: { set: DraftSet }) {
  const { update, pending, marks, setTypes } = useEditor();
  const title = `a set (${setTypes.find((t) => t.id === set.setTypeId)?.label ?? "no type"})`;
  return (
    <div className={`${SECTION_CARD} flex flex-wrap items-center gap-2 border-l-4 border-l-danger`}>
      <MarkWord kind={marks.get(set.key) ?? "removed"} />
      <span className="line-through">{title}</span>
      <button type="button" disabled={pending} className={BUTTON} aria-label={`Restore ${title}`} onClick={() => update((d) => restoreSet(d, set.key))}>
        Restore
      </button>
    </div>
  );
}

function SetHeader({ set, index }: { set: DraftSet; index: number }) {
  const { doc, update, marks, setTypes, incompleteReasons, pending } = useEditor();
  const tools = useRowTools();
  const mark = marks.get(set.key);
  const typeName = setTypes.find((t) => t.id === set.setTypeId)?.label ?? "";
  const rows = setRowKeys(doc, set.key).length;
  const n = index + 1;
  return (
    <div className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-2`}>
      <h3 id={`set-${set.key}-title`} className="text-lg font-semibold">
        Set {n}: {typeName}
      </h3>
      <MarkWord kind={mark} />
      <p>
        {rows} {rows === 1 ? "row" : "rows"}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className={FIELD}>
          Set type of set {index + 1}
          <select value={set.setTypeId} onChange={(e) => update((d) => patchSet(d, set.key, { setTypeId: Number(e.target.value) }))} className={INPUT}>
            {setTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={pending || !canMove(doc.sets, set.key, -1, (s) => !!s.removed)} className={BUTTON} onClick={() => update((d) => moveSet(d, set.key, -1))}>
          Move set {index + 1} up
        </button>
        <button type="button" disabled={pending || !canMove(doc.sets, set.key, 1, (s) => !!s.removed)} className={BUTTON} onClick={() => update((d) => moveSet(d, set.key, 1))}>
          Move set {index + 1} down
        </button>
        <button type="button" disabled={pending || !canJoinAbove(doc, set.key)} className={BUTTON} onClick={() => update((d) => joinWithAbove(d, set.key))}>
          Join set {n} with the set above
        </button>
        <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={() => tools.removeSetAsk(set.key)}>
          Delete set {n}
        </button>
      </div>
      <details className="flex flex-col gap-2">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Band and why incomplete (set {n})</summary>
        <div className="flex flex-col gap-3">
          <RecordPicker
            kind="band"
            label={`Band of set ${n}`}
            value={set.band ? { id: set.band.id, label: set.band.label } : null}
            emptyText="Same as the show"
            onChange={(choice) => update((d) => patchSet(d, set.key, { band: choice ? { id: choice.id, label: choice.label } : null }))}
          />
          <label className={FIELD}>
            Why set {n} is incomplete
            <select
              value={set.incompleteReasonId ?? ""}
              onChange={(e) => update((d) => patchSet(d, set.key, { incompleteReasonId: e.target.value === "" ? null : Number(e.target.value) }))}
              className={INPUT}
            >
              <option value="">Not stated</option>
              {incompleteReasons.map((reason) => (
                <option key={reason.id} value={reason.id}>
                  {reason.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
      <DeleteConfirm anchor={set.key} />
    </div>
  );
}

/** The sets of the show, each with its segments in order, and a form to add a set. */
export function SetsSection() {
  return (
    <RowToolsProvider>
      <SetsBody />
    </RowToolsProvider>
  );
}

function SetsBody() {
  const { doc, update, pending, setTypes } = useEditor();
  const tools = useRowTools();
  const [newType, setNewType] = useState(setTypes[0]?.id ?? 0);
  return (
    <section aria-labelledby="sets" className="flex flex-col gap-4">
      <h2 id="sets" className="text-xl font-semibold">
        Sets and segments
      </h2>
      {liveSets(doc).length === 0 ? <p>This show has no sets.</p> : null}
      <UndoLine />
      <SelectionBar />
      {doc.sets.map((set) => {
        if (set.removed) return set.id === null ? null : <RemovedSet key={set.key} set={set} />;
        const index = liveSets(doc).indexOf(set);
        return (
        <section
          key={set.key}
          aria-labelledby={`set-${set.key}-title`}
          className="flex flex-col gap-3"
          onDragOver={(event) => {
            if (tools.dragging()) event.preventDefault();
          }}
          onDrop={(event) => {
            if (!tools.dragging()) return;
            event.preventDefault();
            tools.dropTo({ setKey: set.key, at: { kind: "end" } });
          }}
        >
          <SetHeader set={set} index={index} />
          {set.segments.length === 0 ? <p>No segments in this set.</p> : <SetRows set={set} />}
          <AddRowButton set={set} position={index + 1} />
          <AddSegmentForm key={`add-${set.key}-${set.segments.length}`} set={set} position={index + 1} />
        </section>
        );
      })}
      <form
        aria-labelledby="add-set"
        className={`${SECTION_CARD} flex flex-col gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          update((d) => addSet(d, newType));
        }}
      >
        <h3 id="add-set" className="font-semibold">
          Add a set
        </h3>
        <label className={FIELD}>
          Set type
          <select value={newType} onChange={(e) => setNewType(Number(e.target.value))} className={INPUT}>
            {setTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending || setTypes.length === 0} className={`${PRIMARY} self-start`}>
          Add the set
        </button>
      </form>
    </section>
  );
}
