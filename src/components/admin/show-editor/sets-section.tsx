"use client";

import { useState } from "react";
import { newKey, type DraftSet } from "@/lib/shows/draft";
import { addBlankRow } from "@/lib/shows/draft-rows";
import { addSet, canMove, moveSet, patchSet } from "@/lib/shows/draft-ops";
import { RecordPicker } from "@/components/admin/record-picker";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { canJoinAbove, joinWithAbove, liveSets, restoreSet, setRowKeys } from "@/lib/shows/draft-moves";
import { BUTTON, FIELD, INPUT, markClass, MarkWord, PRIMARY, SECTION_CARD, useEditor } from "./editor-context";
import { Cite } from "./cite";
import { SetLineup } from "./lineup-section";
import { DeleteConfirm, SelectionBar, UndoLine } from "./row-bars";
import { RowToolsProvider, useRowTools } from "./row-tools";
import { SetRows } from "./set-rows";
import { ShowPanel } from "./show-panel";

/**
 * Start typing rows at the end of a set: a new blank row takes the focus. Rows between rows come
 * from the "+" between them, or Shift+Enter in a row.
 */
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

/** The list of set types, for a set's header and for a new set. */
function SetTypeSelect({ label, value, onChange }: { label: string; value: number; onChange: (setTypeId: number) => void }) {
  const { setTypes } = useEditor();
  return (
    <label className={FIELD}>
      {label}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={INPUT}>
        {setTypes.map((type) => (
          <option key={type.id} value={type.id}>
            {type.label}
          </option>
        ))}
      </select>
    </label>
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
        <SetTypeSelect label={`Set type of set ${n}`} value={set.setTypeId} onChange={(setTypeId) => update((d) => patchSet(d, set.key, { setTypeId }))} />
        <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_TYPE" />
        <button type="button" disabled={pending || !canMove(doc.sets, set.key, -1, (s) => !!s.removed)} className={BUTTON} onClick={() => update((d) => moveSet(d, set.key, -1))}>
          Move set {index + 1} up
        </button>
        <button type="button" disabled={pending || !canMove(doc.sets, set.key, 1, (s) => !!s.removed)} className={BUTTON} onClick={() => update((d) => moveSet(d, set.key, 1))}>
          Move set {index + 1} down
        </button>
        <button type="button" disabled={pending || !canJoinAbove(doc, set.key)} className={BUTTON} onClick={() => update((d) => joinWithAbove(d, set.key, setTypes))}>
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
          <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_BAND" />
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
          <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_INCOMPLETE_REASON" />
        </div>
      </details>
      <SetLineup setKey={set.key} n={n} bandId={set.band?.id ?? doc.show.fields.bandId} />
      <details className="flex flex-col gap-2">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Notes, mentions and changes (set {n})</summary>
        <ShowPanel recordKey={set.key} name={`set ${n}`} />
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
        <SetTypeSelect label="Set type" value={newType} onChange={setNewType} />
        <button type="submit" disabled={pending || setTypes.length === 0} className={`${PRIMARY} self-start`}>
          Add the set
        </button>
      </form>
    </section>
  );
}
