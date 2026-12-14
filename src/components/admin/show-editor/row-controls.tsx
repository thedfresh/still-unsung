"use client";

import type { DraftSegment } from "@/lib/shows/draft";
import { newKey } from "@/lib/shows/draft";
import { breakBefore, canBreakBefore, canStep, liveSets, moveToNewSet, nextSetTypeId, relocate, setOfRow, stepRow } from "@/lib/shows/draft-moves";
import { addBlankRow, chooseTalk, toggleSegue } from "@/lib/shows/draft-rows";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { ROW_CONTROL, useEditor } from "./editor-context";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { useRowTools } from "./row-tools";

/**
 * The controls every row shows (HSA-503): the handle to drag it by and a tick box for a step on
 * several rows. A touch screen has no handle (HSA-362): a browser's drag does not start from a
 * touch everywhere, so there ↑ and ↓ and the menu's moves do the work.
 */
export function RowLead({ segment, name }: { segment: DraftSegment; name: string }) {
  const { pending } = useEditor();
  const tools = useRowTools();
  return (
    <>
      <span
        draggable={!pending}
        title="Drag to move"
        aria-hidden="true"
        data-testid="drag-handle"
        className="inline-flex h-7 w-6 shrink-0 cursor-grab select-none items-center justify-center rounded-control text-muted hover:bg-surface group-hover/row:text-ink max-xl:text-ink pointer-coarse:hidden"
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", segment.key);
          const article = event.currentTarget.closest("article");
          if (article) event.dataTransfer.setDragImage(article, 0, 0);
          tools.startDrag(segment.key);
        }}
        onDragEnd={tools.endDrag}
      >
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
 * The selected row's controls (HSA-503): "→ segue", a labelled toggle; up; down; and the ⋯ menu.
 * Other rows show none of these, so a long setlist reads as titles.
 */
export function RowTail({ segment, setKey, name, onCite }: { segment: DraftSegment; setKey: string; name: string; onCite: () => void }) {
  const { doc, update, pending, focus } = useEditor();
  const items = useMenuItems(segment, setKey, onCite);
  /** Step one place. A row that crosses into another set mounts again, so it asks for the focus. */
  const step = (direction: -1 | 1) => {
    const next = stepRow(doc, segment.key, direction);
    if (setOfRow(next, segment.key)?.key !== setKey) focus.request(segment.key);
    update(() => next);
  };
  const on = segment.values.joinsNext;
  return (
    <>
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
      <button type="button" className={ROW_CONTROL} disabled={pending || !canStep(doc, segment.key, -1)} aria-label={`Move up ${name}`} onClick={() => step(-1)}>
        <span aria-hidden="true">↑</span>
      </button>
      <button type="button" className={ROW_CONTROL} disabled={pending || !canStep(doc, segment.key, 1)} aria-label={`Move down ${name}`} onClick={() => step(1)}>
        <span aria-hidden="true">↓</span>
      </button>
      <MoreMenu name={name} items={items} disabled={pending} />
    </>
  );
}
