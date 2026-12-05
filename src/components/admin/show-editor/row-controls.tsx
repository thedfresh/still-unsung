"use client";

import type { DraftSegment } from "@/lib/shows/draft";
import { newKey } from "@/lib/shows/draft";
import { breakBefore, canBreakBefore, canStep, liveSets, moveToNewSet, nextSetTypeId, relocate, setOfRow, stepRow } from "@/lib/shows/draft-moves";
import { addBlankRow, chooseTalk } from "@/lib/shows/draft-rows";
import { ROW_CONTROL, useEditor } from "./editor-context";
import { RowMenu, type MenuItem } from "./row-menu";
import { useRowTools } from "./row-tools";

/**
 * The frequent controls at the start of a row: the handle to drag it by and a tick box. A touch
 * screen has no handle (HSA-362): a browser's drag does not start from a touch everywhere, so
 * there ↑ and ↓ and the menu's moves do the work.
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
        className="size-6 shrink-0 accent-gold-darker"
        checked={tools.selected.has(segment.key)}
        disabled={pending}
        onChange={() => {}}
        onClick={(event) => tools.toggle(segment.key, event.shiftKey)}
      />
    </>
  );
}

/** The menu of a row: everything that is not up, down or delete. */
function useMenuItems(segment: DraftSegment, setKey: string, onDetails: () => void, onCite: () => void): MenuItem[] {
  const { doc, update, setTypes, focus } = useEditor();
  const items: MenuItem[] = [{ label: "Details", onSelect: onDetails }];
  // A citation hangs from a saved row: a new row has none until it saves.
  if (doc.panels[segment.key]) items.push({ label: "Cite", onSelect: onCite });
  if (canBreakBefore(doc, segment.key)) {
    items.push({ label: "Setbreak before this row", onSelect: () => update((d) => breakBefore(d, segment.key, setTypes)) });
  }
  liveSets(doc).forEach((other, index) => {
    if (other.key === setKey) return;
    const type = setTypes.find((t) => t.id === other.setTypeId)?.label ?? "";
    items.push({ label: `Move to set ${index + 1}: ${type}`, onSelect: () => update((d) => relocate(d, [segment.key], { setKey: other.key, at: { kind: "end" } })) });
  });
  items.push({ label: "Move to a new set", onSelect: () => update((d) => moveToNewSet(d, [segment.key], nextSetTypeId(setTypes, liveSets(d).at(-1)?.setTypeId))) });
  items.push({
    label: "Insert a row below",
    onSelect: () => {
      focus.request(newKey(doc, "seg").key);
      update((d) => addBlankRow(d, setKey, { kind: "after", key: segment.key }));
    },
  });
  items.push({ label: "Mark as talk", onSelect: () => update((d) => chooseTalk(d, setKey, segment.key)) });
  return items;
}

/** The frequent controls at the end of a row: up, down, delete, and the menu. */
export function RowTail({ segment, setKey, name, onDetails, onCite }: { segment: DraftSegment; setKey: string; name: string; onDetails: () => void; onCite: () => void }) {
  const { doc, update, pending, focus } = useEditor();
  const tools = useRowTools();
  const items = useMenuItems(segment, setKey, onDetails, onCite);
  /** Step one place. A row that crosses into another set mounts again, so it asks for the focus. */
  const step = (direction: -1 | 1) => {
    const next = stepRow(doc, segment.key, direction);
    if (setOfRow(next, segment.key)?.key !== setKey) focus.request(segment.key);
    update(() => next);
  };
  return (
    <>
      <button type="button" className={ROW_CONTROL} disabled={pending || !canStep(doc, segment.key, -1)} aria-label={`Move up ${name}`} onClick={() => step(-1)}>
        <span aria-hidden="true">↑</span>
      </button>
      <button type="button" className={ROW_CONTROL} disabled={pending || !canStep(doc, segment.key, 1)} aria-label={`Move down ${name}`} onClick={() => step(1)}>
        <span aria-hidden="true">↓</span>
      </button>
      <button type="button" className={ROW_CONTROL} disabled={pending} aria-label={`Delete ${name}`} onClick={() => tools.remove([segment.key], segment.key)}>
        <span aria-hidden="true">×</span>
      </button>
      <RowMenu label={`More for ${name}`} items={items} disabled={pending} buttonClass={ROW_CONTROL}>
        <span aria-hidden="true">⋯</span>
      </RowMenu>
    </>
  );
}
