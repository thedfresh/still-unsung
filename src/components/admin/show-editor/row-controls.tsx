"use client";

import type { SyntheticEvent } from "react";
import type { DraftSegment } from "@/lib/shows/draft";
import { newKey } from "@/lib/shows/draft";
import { breakBefore, canBreakBefore, canStep, liveSets, moveToNewSet, nextSetTypeId, relocate, setOfRow, stepRow, type Destination } from "@/lib/shows/draft-moves";
import { HANDLE, MoveButtons } from "@/components/admin/ui/list-row";
import { usePointerDrag, type DropAt } from "@/components/admin/ui/pointer-drag";
import { addBlankRow, chooseTalk, toggleSegue } from "@/lib/shows/draft-rows";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { useEditor } from "./editor-context";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { useRowTools } from "./row-tools";

/** The places a dragged setlist row can drop on (`data-setlist-drop`): every row, and the line of an empty set (HSA-528). */
const SETLIST_DROP = "data-setlist-drop";

/** Where a drop lands, from the place the pointer is over: before or after a row, or at the end of an empty set. */
function destinationOf(at: DropAt): Destination {
  const setKey = at.element.dataset.setKey ?? "";
  const key = at.element.dataset.dropKey;
  return key ? { setKey, at: { kind: at.side, key } } : { setKey, at: { kind: "end" } };
}

/**
 * The controls every row shows first (HSA-503): the handle to drag it by and a tick box for a step
 * on several rows. HSA-528: the handle shows on every screen and drags by pointer events, so a
 * finger drags too; it moves the ticked rows when the dragged row is ticked.
 */
export function RowLead({ segment, name }: { segment: DraftSegment; name: string }) {
  const { pending } = useEditor();
  const tools = useRowTools();
  const drag = usePointerDrag({
    disabled: pending,
    rows: () => [...document.querySelectorAll<HTMLElement>(`[${SETLIST_DROP}]`)].filter((row) => row.dataset.dropKey !== segment.key),
    onStep: (step) => tools.setDrag(step && { key: segment.key, dy: step.dy, over: step.over && { key: step.over.element.dataset.dropKey ?? null, setKey: step.over.element.dataset.setKey ?? "", side: step.over.side } }),
    onDrop: (at) => tools.dropTo(segment.key, destinationOf(at)),
  });
  return (
    <>
      <span title="Drag to move" aria-hidden="true" data-testid="drag-handle" className={`${HANDLE} hover:bg-surface`} {...drag}>
        ⠿
      </span>
      <input
        type="checkbox"
        aria-label={`Tick ${name}`}
        className="size-6 shrink-0 accent-ink"
        checked={tools.selected.has(segment.key)}
        disabled={pending}
        onChange={() => {}}
        onClick={(event) => tools.toggle(segment.key, event.shiftKey)}
      />
    </>
  );
}

/** The selected row's ⋯ menu: insert, cite, the moves to other sets, talk, and Delete in red, last. */
function useMenuItems(segment: DraftSegment, setKey: string, onCite: () => void): MenuItem[] {
  const { doc, update, setTypes, focus } = useEditor();
  const tools = useRowTools();
  const insert = (where: "before" | "after") => () => {
    focus.request(newKey(doc, "seg").key);
    update((d) => addBlankRow(d, setKey, { kind: where, key: segment.key }));
  };
  const items: MenuItem[] = [
    { label: "Insert above", onSelect: insert("before") },
    { label: "Insert below", onSelect: insert("after") },
  ];
  // A citation hangs from a saved row: a new row has none until it saves.
  if (doc.panels[segment.key]) items.push({ label: "Cite this row", onSelect: onCite });
  if (canBreakBefore(doc, segment.key)) {
    items.push({ label: "Setbreak before this row", onSelect: () => update((d) => breakBefore(d, segment.key, setTypes)) });
  }
  liveSets(doc).forEach((other, index) => {
    if (other.key === setKey) return;
    const type = setTypes.find((t) => t.id === other.setTypeId)?.label ?? "";
    items.push({ label: `Move to set ${index + 1}: ${type}`, onSelect: () => update((d) => relocate(d, [segment.key], { setKey: other.key, at: { kind: "end" } })) });
  });
  items.push({ label: "Move to a new set", onSelect: () => update((d) => moveToNewSet(d, [segment.key], nextSetTypeId(setTypes, liveSets(d).at(-1)?.setTypeId))) });
  items.push({ label: "Mark as talk", onSelect: () => update((d) => chooseTalk(d, setKey, segment.key)) });
  items.push({ label: "Delete", onSelect: () => tools.remove([segment.key]), danger: { icon: <TrashIcon /> } });
  return items;
}

/**
 * The segue switch at the end of every setlist row (HSA-533): 40 × 30 px, filled green with `>`
 * when the row runs into the next segment, white when not. One tap sets "runs into the next
 * segment" in the draft. It does not select the row, so the panel stays on what it shows.
 */
const SEGUE_SWITCH =
  "inline-flex h-[30px] w-10 items-center justify-center rounded-control border text-base font-bold leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60";
const SEGUE_ON = `${SEGUE_SWITCH} border-green-dark bg-green-dark text-paper`;
const SEGUE_OFF = `${SEGUE_SWITCH} border-line bg-paper text-muted hover:border-muted`;

export function SegueSwitch({ segment, setKey, name }: { segment: DraftSegment; setKey: string; name: string }) {
  const { update, pending } = useEditor();
  const on = segment.values.joinsNext;
  // The row selects itself on a click or a focus inside it: the switch keeps both to itself.
  const keep = (event: SyntheticEvent) => event.stopPropagation();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Segue: ${name} runs into the next segment`}
      title={on ? "Runs into the next segment" : "Does not run into the next segment"}
      data-segue-switch=""
      disabled={pending}
      className={on ? SEGUE_ON : SEGUE_OFF}
      onFocus={keep}
      onClick={(event) => {
        keep(event);
        update((d) => toggleSegue(d, setKey, segment.key));
      }}
    >
      <span aria-hidden="true">{on ? ">" : ""}</span>
    </button>
  );
}

/**
 * The selected row's controls before its segue switch (HSA-533): ↑ and ↓ (HSA-528), 44 × 40 px,
 * which step it one place, across a set's edge too, and the ⋯ menu. A row selects itself when a
 * control in it takes the keyboard focus, so the keyboard reaches them too.
 */
export function RowTail({ segment, setKey, name, onCite }: { segment: DraftSegment; setKey: string; name: string; onCite: () => void }) {
  const { doc, update, pending, focus } = useEditor();
  /** Step one place. A row that crosses into another set mounts again, so it asks for the focus. */
  const step = (direction: -1 | 1) => {
    const next = stepRow(doc, segment.key, direction);
    if (setOfRow(next, segment.key)?.key !== setKey) focus.request(segment.key);
    update(() => next);
  };
  return (
    <>
      {/* At the top or the bottom of the setlist the button used is disabled: the other arrow takes the focus. */}
      <MoveButtons name={name} canUp={!pending && canStep(doc, segment.key, -1)} canDown={!pending && canStep(doc, segment.key, 1)} onStep={step} />
      <RowMenu segment={segment} setKey={setKey} name={name} onCite={onCite} />
    </>
  );
}

/** The selected row's ⋯ menu. */
function RowMenu({ segment, setKey, name, onCite }: { segment: DraftSegment; setKey: string; name: string; onCite: () => void }) {
  const { pending } = useEditor();
  const items = useMenuItems(segment, setKey, onCite);
  return <MoreMenu name={name} items={items} disabled={pending} />;
}
