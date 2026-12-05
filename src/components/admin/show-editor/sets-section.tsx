"use client";

import { useEffect, useRef, useState } from "react";
import { CITED_FACTS } from "@/lib/citations/cite";
import { newKey, type DraftSet } from "@/lib/shows/draft";
import { addBlankRow } from "@/lib/shows/draft-rows";
import { addSet, patchSet } from "@/lib/shows/draft-ops";
import { RecordPicker } from "@/components/admin/record-picker";
import { liveSets, restoreSet, setRowKeys } from "@/lib/shows/draft-moves";
import { BUTTON, FIELD, INPUT, markClass, MarkWord, PRIMARY, SECTION_CARD, useEditor } from "./editor-context";
import { Cite, RecordCite } from "./cite";
import { SetLineup } from "./lineup-section";
import { RecordFooter } from "./record-footer";
import { DeleteConfirm, SelectionBar, UndoLine } from "./row-bars";
import { RowToolsProvider, useRowTools } from "./row-tools";
import { SetMenu } from "./set-menu";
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
function SetTypeSelect({ label, value, onChange, inline = false }: { label: string; value: number; onChange: (setTypeId: number) => void; inline?: boolean }) {
  const { setTypes } = useEditor();
  return (
    <label className={inline ? "flex items-center gap-2 text-small font-semibold text-body" : FIELD}>
      {label}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={inline ? `${INPUT} w-auto` : INPUT}>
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

/** A disclosure link under the set's line. Opened, it takes the full width, below the others. */
const DISCLOSURE = "open:order-last open:w-full";
const DISCLOSURE_LINK = "inline-flex min-h-7 cursor-pointer items-center text-small font-semibold text-gold-darker underline underline-offset-2 hover:text-ink";

/**
 * What the set ⋯ menu opens in the header (HSA-355): the set's cite form, and its notes, mentions
 * and changes. Closing the cite form returns the focus to the menu; "Changes to this set" opens
 * the disclosure and moves the focus to it.
 */
function useSetMenuTargets() {
  const [citing, setCiting] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const changes = useRef<HTMLDetailsElement>(null);
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesAsked, setChangesAsked] = useState(0);
  useEffect(() => {
    if (changesAsked === 0) return;
    requestAnimationFrame(() => {
      changes.current?.scrollIntoView({ block: "nearest" });
      changes.current?.querySelector("summary")?.focus();
    });
  }, [changesAsked]);
  return {
    citing,
    menuButton,
    changes,
    changesOpen,
    setChangesOpen,
    openCite: () => setCiting(true),
    closeCite: () => {
      setCiting(false);
      menuButton.current?.focus();
    },
    openChanges: () => {
      setChangesOpen(true);
      setChangesAsked((n) => n + 1);
    },
  };
}

/**
 * A set's header: one line with the name and row count, the set type, its cite mark and the set ⋯
 * menu (HSA-355), then one line of disclosure links (HSA-349). "Cite the whole set…" opens the
 * set's cite form under the line.
 */
function SetHeader({ set, index }: { set: DraftSet; index: number }) {
  const { doc, update, marks, setTypes, incompleteReasons } = useEditor();
  const { citing, menuButton, changes, changesOpen, setChangesOpen, openCite, closeCite, openChanges } = useSetMenuTargets();
  const mark = marks.get(set.key);
  const typeName = setTypes.find((t) => t.id === set.setTypeId)?.label ?? "";
  const rows = setRowKeys(doc, set.key).length;
  const n = index + 1;
  return (
    <div className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-1`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id={`set-${set.key}-title`} className="text-base font-semibold">
          Set {n}: {typeName}
        </h3>
        <MarkWord kind={mark} />
        <p className="text-small text-muted">
          {rows} {rows === 1 ? "row" : "rows"}
        </p>
        <SetTypeSelect inline label={`Set type of set ${n}`} value={set.setTypeId} onChange={(setTypeId) => update((d) => patchSet(d, set.key, { setTypeId }))} />
        <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_TYPE" inline />
        <SetMenu set={set} n={n} onCite={openCite} onChanges={openChanges} buttonRef={menuButton} />
        {citing ? <RecordCite recordKey={set.key} name={`set ${n}`} aspects={CITED_FACTS.set} onClose={closeCite} /> : null}
      </div>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
        <details className={DISCLOSURE}>
          <summary className={DISCLOSURE_LINK}>Band and why incomplete (set {n})</summary>
          <div className="mt-2 flex flex-col gap-3">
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
            <RecordFooter name={`set ${n}`} value={set} onChange={(patch) => update((d) => patchSet(d, set.key, patch))} />
          </div>
        </details>
        <SetLineup setKey={set.key} n={n} bandId={set.band?.id ?? doc.show.fields.bandId} className={DISCLOSURE} linkClass={DISCLOSURE_LINK} />
        <details ref={changes} open={changesOpen} onToggle={(event) => setChangesOpen(event.currentTarget.open)} className={DISCLOSURE}>
          <summary className={DISCLOSURE_LINK}>Notes, mentions and changes (set {n})</summary>
          <div className="mt-2">
            <ShowPanel recordKey={set.key} name={`set ${n}`} />
          </div>
        </details>
      </div>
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
      {/* The setlist as a whole, above set 1, with its cite mark (HSA-350). */}
      <div className="flex items-center gap-2">
        <h2 id="sets" className="text-small font-semibold tracking-wide uppercase">
          Setlist
        </h2>
        <Cite recordKey="show" name="the show" aspect="SHOW_SETLIST" />
      </div>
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
