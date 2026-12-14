"use client";

import type { SyntheticEvent } from "react";
import type { DraftSegment } from "@/lib/shows/draft";
import { newKey } from "@/lib/shows/draft";
import { breakBefore, canBreakBefore, canStep, liveSets, moveToNewSet, nextSetTypeId, relocate, setOfRow, stepRow, type Destination } from "@/lib/shows/draft-moves";
import { HANDLE, MOVE_BUTTON } from "@/components/admin/ui/list-row";
import { usePointerDrag, type DropAt } from "@/components/admin/ui/pointer-drag";
import { addBlankRow, chooseTalk, toggleSegue } from "@/lib/shows/draft-rows";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { ROW_CONTROL, useEditor } from "./editor-context";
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

/** The segue toggle when the row runs into the next one: filled green (gold is for Save only), so the state shows at rest. */
const SEGUE_ON = "inline-flex h-7 shrink-0 items-center justify-center rounded-control border border-green-dark bg-green-dark px-2 text-small font-semibold text-paper";
const SEGUE_OFF = `${ROW_CONTROL} px-2`;

/**
 * A row's controls at its right end. The selected row (HSA-503) shows "→ segue", a labelled
 * toggle, and the ⋯ menu; every row shows ↑ and ↓ (HSA-528), 44 × 40 px, which step it one place,
 * across a set's edge too.
 */
export function RowTail({ segment, setKey, name, selected, onCite }: { segment: DraftSegment; setKey: string; name: string; selected: boolean; onCite: () => void }) {
  const { doc, update, pending, focus } = useEditor();
  /** Step one place. A row that crosses into another set mounts again, so it asks for the focus. */
  const step = (direction: -1 | 1) => {
    const next = stepRow(doc, segment.key, direction);
    if (setOfRow(next, segment.key)?.key !== setKey) focus.request(segment.key);
    update(() => next);
  };
  const on = segment.values.joinsNext;
  // A tap on ↑ or ↓ moves the row and does not select it (HSA-528): a selected row grows its segue
  // toggle and ⋯, and the buttons must not shift under the finger before the tap ends.
  const keep = (event: SyntheticEvent) => event.stopPropagation();
  return (
    <>
      {selected ? (
        <button
          type="button"
          aria-pressed={on}
          aria-label={`Segue: ${name} runs into the next segment`}
          title="Segue: runs into the next segment"
          disabled={pending}
          className={on ? SEGUE_ON : SEGUE_OFF}
          onClick={() => update((d) => toggleSegue(d, setKey, segment.key))}
        >
          <span aria-hidden="true">→ segue</span>
        </button>
      ) : null}
      <button type="button" className={MOVE_BUTTON} disabled={pending || !canStep(doc, segment.key, -1)} aria-label={`Move up ${name}`} onFocus={keep} onClick={(event) => (keep(event), step(-1))}>
        <span aria-hidden="true">↑</span>
      </button>
      <button type="button" className={MOVE_BUTTON} disabled={pending || !canStep(doc, segment.key, 1)} aria-label={`Move down ${name}`} onFocus={keep} onClick={(event) => (keep(event), step(1))}>
        <span aria-hidden="true">↓</span>
      </button>
      {selected ? <RowMenu segment={segment} setKey={setKey} name={name} onCite={onCite} /> : null}
    </>
  );
}

/** The selected row's ⋯ menu. */
function RowMenu({ segment, setKey, name, onCite }: { segment: DraftSegment; setKey: string; name: string; onCite: () => void }) {
  const { pending } = useEditor();
  const items = useMenuItems(segment, setKey, onCite);
  return <MoreMenu name={name} items={items} disabled={pending} />;
}
