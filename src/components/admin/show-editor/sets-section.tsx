"use client";

import { useRef, useState } from "react";
import { CITED_FACTS } from "@/lib/citations/cite";
import { newKey, type DraftSet } from "@/lib/shows/draft";
import { addBlankRow } from "@/lib/shows/draft-rows";
import { addSet, moveSet, patchSet } from "@/lib/shows/draft-ops";
import { SMALL_LABEL } from "@/components/ui/styles";
import { liveSets, restoreSet, setRowKeys } from "@/lib/shows/draft-moves";
import { BUTTON, FIELD, INPUT, markClass, MarkWord, PRIMARY, proposedClass, ProposedWord, SECTION_CARD, useEditor } from "./editor-context";
import { Cite, RecordCite } from "./cite";
import { useSetLineupCount } from "./lineup-section";
import { DeleteConfirm, SelectionBar, UndoLine } from "./row-bars";
import { useRowTools } from "./row-tools";
import { useSetActions } from "./set-menu";
import { partLabel, SET_PARTS, SetPartSection, type SetPart } from "./set-parts";
import { DropLine, ListRow, RowList } from "@/components/admin/ui/list-row";
import { ListButton } from "@/components/admin/record-editor/controls";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { SetRows } from "./set-rows";
import { countNote } from "@/lib/data/wording/record-groups";
import { setTypeWords } from "@/lib/data/wording/shows";

/**
 * "+ Add a row to set N", the list's add button (HSA-503): a new blank row at the end of the set
 * takes the focus. Rows between rows come from "Insert above" and "Insert below" in the selected
 * row's ⋯, or Shift+Enter in a row.
 */
function AddRowButton({ set, position }: { set: DraftSet; position: number }) {
  const { doc, update, pending, focus } = useEditor();
  return (
    <ListButton
      label={`Add a row to set ${position}`}
      disabled={pending}
      onClick={() => {
        focus.request(newKey(doc, "seg").key);
        update((d) => addBlankRow(d, set.key, { kind: "end" }));
      }}
    />
  );
}

/** The list of set types, for a set's header and for a new set. */
function SetTypeSelect({ label, value, onChange, inline = false }: { label: string; value: number; onChange: (setTypeId: number) => void; inline?: boolean }) {
  const { setTypes } = useEditor();
  // In a set's line the heading names the set and the select names its type ("Set 1 · Main set"),
  // so there the select's label is for screen readers only (HSA-553).
  return (
    <label className={inline ? "flex items-center" : FIELD}>
      <span className={inline ? "sr-only" : undefined}>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={inline ? `${INPUT} w-auto` : INPUT}>
        {setTypes.map((type) => (
          <option key={type.id} value={type.id}>
            {setTypeWords(type.label)}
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

/**
 * A set's header: one line with the name and row count, the set type and its cite mark (HSA-503).
 * The band, the set's own lineup and its notes open from the set's ⋯ under the line, one at a
 * time. "Cite this row" in the ⋯ opens the set's cite form under the line the same way. Closing
 * either returns the focus to the set's title.
 */
function SetHeader({ set, index, citing, onCloseCite, said, part, onClosePart, lineupCount }: { set: DraftSet; index: number; citing: boolean; onCloseCite: () => void; said: string | null; part: SetPart | null; onClosePart: () => void; lineupCount: number }) {
  const { doc, update, marks, proposed } = useEditor();
  const title = useRef<HTMLHeadingElement>(null);
  const mark = marks.get(set.key);
  const offer = proposed.marks.get(set.key);
  const rows = setRowKeys(doc, set.key).length;
  const n = index + 1;
  const closeCite = () => {
    onCloseCite();
    title.current?.focus();
  };
  const closePart = () => {
    onClosePart();
    title.current?.focus();
  };
  return (
    <div className={`${SECTION_CARD} ${markClass(mark)} ${proposedClass(offer, mark)} flex flex-col gap-1`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 ref={title} tabIndex={-1} id={`set-${set.key}-title`} className="text-base font-semibold">
          Set {n}
        </h3>
        <span aria-hidden="true" className="text-muted">
          ·
        </span>
        <SetTypeSelect inline label={`Set type of set ${n}`} value={set.setTypeId} onChange={(setTypeId) => update((d) => patchSet(d, set.key, { setTypeId }))} />
        <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_TYPE" />
        <MarkWord kind={mark} />
        <ProposedWord kind={offer} />
        <p className="text-small text-muted">{countNote(rows, "segment")}</p>
        {said ? (
          <span role="status" className="text-small">
            {said}
          </span>
        ) : null}
        {citing ? <RecordCite recordKey={set.key} name={`set ${n}`} aspects={CITED_FACTS.set} onClose={closeCite} /> : null}
      </div>
      {part ? <SetPartSection set={set} n={n} part={part} lineupCount={lineupCount} onClose={closePart} /> : null}
      <DeleteConfirm setKey={set.key} />
    </div>
  );
}

/** The sets of the show, each with its segments in order, and a form to add a set. The editor holds the row tools, which the segment panel shares. */
export function SetsSection() {
  return <SetsBody />;
}

/**
 * One set on the one row pattern (HSA-512): its header is the row's line, its setlist rows follow
 * under it. The handle, Alt ↑ and Alt ↓ and the ⋯ move the set; the ⋯ also opens the set's band,
 * lineup and notes (HSA-503), joins it with the set above, cites it, copies its reference, opens
 * its changes (HSA-357) and deletes it.
 */
function SetRow({ set, index, count }: { set: DraftSet; index: number; count: number }) {
  const { doc, update, pending, openHistory } = useEditor();
  const tools = useRowTools();
  const [citing, setCiting] = useState(false);
  const [part, setPart] = useState<SetPart | null>(null);
  const n = index + 1;
  const stored = doc.panels[set.key];
  const lineupCount = useSetLineupCount(set.key);
  const { actions: own, said } = useSetActions(set, n, () => openHistory(stored ? { id: stored.entityId, name: `set ${n}` } : null));
  const actions = [...SET_PARTS.map((p) => ({ label: partLabel(p, n, lineupCount), onSelect: () => setPart(p) })), ...own];
  return (
    <ListRow
      rowKey={set.key}
      name={`set ${n}`}
      index={index}
      count={count}
      disabled={pending}
      onMove={(to) => update((d) => moveSet(d, index, to))}
      actions={actions}
      onCite={stored ? () => setCiting(true) : undefined}
      onDelete={() => tools.removeSetAsk(set.key)}
      after={
        <section aria-labelledby={`set-${set.key}-title`} className="flex flex-col gap-3">
          {set.segments.length === 0 ? (
            // A dragged row drops at the end of an empty set here (HSA-528).
            <p data-setlist-drop="" data-set-key={set.key} className="relative">
              {tools.drag?.over?.setKey === set.key && tools.drag.over.key === null ? <DropLine side={tools.drag.over.side} edge /> : null}
              No segments in this set.
            </p>
          ) : (
            <SetRows set={set} />
          )}
          <AddRowButton set={set} position={n} />
        </section>
      }
    >
      <div className="w-full min-w-0">
        <SetHeader set={set} index={index} citing={citing} onCloseCite={() => setCiting(false)} said={said} part={part} onClosePart={() => setPart(null)} lineupCount={lineupCount} />
      </div>
    </ListRow>
  );
}

function SetsBody() {
  const { doc, update, pending, setTypes } = useEditor();
  const [newType, setNewType] = useState(setTypes[0]?.id ?? 0);
  const [adding, setAdding] = useState(false);
  const live = liveSets(doc);
  return (
    <section aria-labelledby="sets" className="flex flex-col gap-4">
      {/* The setlist as a whole, above set 1, with its cite mark (HSA-350). */}
      <div className="flex items-center gap-2">
        <h2 id="sets" className={SMALL_LABEL}>
          Setlist
        </h2>
        <Cite recordKey="show" name="the show" aspect="SHOW_SETLIST" />
      </div>
      {liveSets(doc).length === 0 ? <p>This show has no sets.</p> : null}
      <UndoLine />
      <SelectionBar />
      <RowList label="Sets" onReorder={pending ? undefined : (from, to) => update((d) => moveSet(d, from, to))}>
        {live.map((set, index) => (
          <SetRow key={set.key} set={set} index={index} count={live.length} />
        ))}
      </RowList>
      {doc.sets.map((set) => (set.removed && set.id !== null ? <RemovedSet key={set.key} set={set} /> : null))}
      {/* "+ Add a set" is the list's add button (HSA-513); it opens the form with the set type. */}
      {adding ? (
        <form
          aria-labelledby="add-set"
          className={`${SECTION_CARD} flex flex-col gap-3`}
          onSubmit={(event) => {
            event.preventDefault();
            update((d) => addSet(d, newType));
            setAdding(false);
          }}
        >
          <h3 id="add-set" className="font-semibold">
            Add a set
          </h3>
          <SetTypeSelect label="Set type" value={newType} onChange={setNewType} />
          <span className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending || setTypes.length === 0} className={PRIMARY}>
              Add the set
            </button>
            <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </span>
        </form>
      ) : (
        <ListButton label="Add a set" disabled={pending || setTypes.length === 0} onClick={() => setAdding(true)} />
      )}
    </section>
  );
}
