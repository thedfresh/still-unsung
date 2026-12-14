"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { useEntryPanel, type EntryPanel } from "@/components/admin/record-panel/entry-menu";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { LabelsLeft } from "@/components/admin/ui/compact";
import { revealInGroup } from "@/components/admin/ui/reveal-in-group";

/**
 * The one pattern for a list inside a record (HSA-504): members, names, credits, passages, places,
 * notes, mentions, contents, bill, lineup. A row has a line of its main fields, a one-line summary
 * that opens the row's other fields in place (one row open at a time), and one ⋯ keyboard menu:
 * Move up, Move down, the row's own actions, Cite this row, its notes, mentions and changes, Delete
 * in red. Where order matters, a drag handle and
 * Alt+↑/↓ move the row; no field holds a typed order number.
 */

/** The row now open in a list: one at a time. */
const OpenRow = createContext<{
  open: string | null;
  setOpen: (key: string | null) => void;
} | null>(null);
/**
 * The list's move, for the drag handle: from one index to another. `type` is the list's own drag
 * data type: a drop takes only a drag that started from a handle of the same list.
 */
const Reorder = createContext<{ move: (from: number, to: number) => void; type: string } | null>(null);

/** A list of rows. `onReorder` turns on the drag handle. */
export function RowList({ children, onReorder, label }: { children: ReactNode; onReorder?: (from: number, to: number) => void; label?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  // Drag data types are lower case; the list's ID makes the type its own.
  const type = `application/x-list-row-${useId().replace(/[^a-z0-9]/gi, "").toLowerCase()}`;
  return (
    <OpenRow.Provider value={{ open, setOpen }}>
      <Reorder.Provider value={onReorder ? { move: onReorder, type } : null}>
        <ul aria-label={label} className="flex flex-col gap-3">
          <LabelsLeft value={false}>{children}</LabelsLeft>
        </ul>
      </Reorder.Provider>
    </OpenRow.Provider>
  );
}

interface RowProps {
  /** The row's key: the list opens one row at a time by it. */
  rowKey: string;
  /** The row's name in the menu and the buttons, for example "member 1". */
  name: string;
  /** Where the row stands in its list, for Move and drag. */
  index: number;
  count: number;
  /** The main fields, in the row's line. */
  children: ReactNode;
  /** What a closed row says about the fields behind it. Empty: the button reads "Details". */
  summary?: string;
  /** The fields that open in place. */
  details?: ReactNode;
  /** True when a field behind the summary is wrong: a new save refusal opens the row. It can be closed again. */
  refused?: boolean;
  /** Where order matters: moves the row to an index. */
  onMove?: (to: number) => void;
  /** The row's own actions, after Move: a lyric place's Split, a set's Join. */
  actions?: MenuItem[];
  /** Opens the cite form for this row. */
  onCite?: () => void;
  /** The row's record panel (notes, mentions and changes), for a stored row: the menu opens it under the row. */
  panel?: EntryPanel;
  /** Deletes the row. */
  onDelete?: () => void;
  /** Why the row cannot be deleted. It shows beside the ⋯ instead of Delete. */
  blocked?: string | null;
  /** True while a save runs: the ⋯ menu waits. */
  disabled?: boolean;
  /** More classes for the row, for example a draft's mark on its edge. */
  className?: string;
  /** A body under the row's line, a whole line wide, always shown: a set's setlist rows. */
  after?: ReactNode;
}

/** One row of a `RowList`. */
export function ListRow({ rowKey, name, index, count, children, summary = "", details, refused, onMove, actions = [], onCite, panel, onDelete, blocked, disabled, className = "", after }: RowProps) {
  const ctx = useContext(OpenRow);
  const reorder = useContext(Reorder);
  const detailsId = useId();
  const [dragging, setDragging] = useState(false);
  const summaryButton = useRef<HTMLButtonElement>(null);
  const handle = useRef<HTMLSpanElement>(null);
  const record = useEntryPanel(name, panel);
  // Only a new refusal opens the row, not each render, so the row can be closed while the refusal
  // stands. The state adjusts while rendering. Each refused row opens, not only one.
  const refusal = useContext(SaveRefusal);
  const [seen, setSeen] = useState(refusal);
  const [forced, setForced] = useState(false);
  if (refusal !== seen) {
    setSeen(refusal);
    setForced(refusal !== "" && Boolean(refused));
  }
  const open = forced || ctx?.open === rowKey;
  // A refused row inside a closed group (HSA-517) opens the group too, once for each new refusal.
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (forced) revealInGroup(row.current);
  }, [forced, seen]);
  function toggle() {
    if (open) {
      setForced(false);
      if (ctx?.open === rowKey) ctx.setOpen(null);
    } else ctx?.setOpen(rowKey);
  }
  const items: MenuItem[] = [];
  if (onMove) {
    if (index > 0) items.push({ label: "Move up", onSelect: () => onMove(index - 1) });
    if (index < count - 1) items.push({ label: "Move down", onSelect: () => onMove(index + 1) });
  }
  items.push(...actions);
  if (onCite) items.push({ label: "Cite this row", onSelect: onCite });
  items.push(...record.items);
  if (onDelete && !blocked)
    items.push({
      label: "Delete",
      onSelect: onDelete,
      danger: { icon: <TrashIcon /> },
    });

  // Alt+↑/↓ moves the row only from its summary or its handle: in a field, the keys stay the field's.
  function onKey(event: KeyboardEvent<HTMLLIElement>) {
    if (!onMove || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    if (event.target !== summaryButton.current && event.target !== handle.current) return;
    event.preventDefault();
    const to = event.key === "ArrowUp" ? index - 1 : index + 1;
    if (to >= 0 && to < count) onMove(to);
  }

  return (
    <li
      ref={row}
      className={`min-w-0 border-t border-line pt-3 first:border-t-0 first:pt-0 flex min-h-12 flex-wrap items-end gap-x-3 gap-y-2 ${dragging ? "opacity-60" : ""} ${className}`}
      onKeyDown={onKey}
      // A drop is taken only from this list's own handle: not text, a file or another list's row.
      onDragOver={
        reorder
          ? (event) => {
              if (event.dataTransfer.types.includes(reorder.type)) event.preventDefault();
            }
          : undefined
      }
      onDrop={
        reorder
          ? (event) => {
              if (!event.dataTransfer.types.includes(reorder.type)) return;
              event.preventDefault();
              const data = event.dataTransfer.getData(reorder.type);
              const from = data === "" ? NaN : Number(data);
              if (Number.isInteger(from) && from >= 0 && from < count && from !== index) reorder.move(from, index);
            }
          : undefined
      }
    >
      {reorder ? (
        // The handle takes the focus, so Alt+↑/↓ also works on a row with no summary.
        <span
          ref={handle}
          role="img"
          tabIndex={0}
          aria-label={`Drag ${name}`}
          title="Drag to move, or press Alt and ↑ or ↓ here"
          draggable
          className="cursor-grab select-none self-center rounded-control px-1 text-muted focus-visible:outline-2 focus-visible:outline-ink"
          onDragStart={(event) => {
            event.dataTransfer.setData(reorder.type, String(index));
            event.dataTransfer.effectAllowed = "move";
            setDragging(true);
          }}
          onDragEnd={() => setDragging(false)}
        >
          ⠿
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-x-3 gap-y-2">{children}</div>
      <span className="ml-auto flex shrink-0 items-center gap-2 self-end pb-0.5">
        {blocked ? <span className="max-w-64 text-small text-muted">{blocked}</span> : null}
        {items.length > 0 ? <MoreMenu name={name} items={items} disabled={disabled} buttonRef={record.button} /> : null}
      </span>
      {details ? (
        <>
          <button
            ref={summaryButton}
            type="button"
            className="w-full min-w-0 text-left text-small text-muted underline-offset-2 hover:text-ink hover:underline"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={`Details of ${name}`}
            onClick={toggle}
          >
            {summary === "" ? "Details" : summary}
          </button>
          <div id={detailsId} hidden={!open} className="flex w-full min-w-0 basis-full flex-col gap-3 border-t border-line pt-3">
            {open ? details : null}
          </div>
        </>
      ) : null}
      {record.box}
      {after ? <div className="w-full min-w-0 basis-full">{after}</div> : null}
    </li>
  );
}
