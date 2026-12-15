"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import type { ChangeKind } from "@/lib/changes/draft-change";
import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import type { RowChange } from "@/lib/order/row-changes";
import { dropIndex, liftedStyle, usePointerDrag } from "@/components/admin/ui/pointer-drag";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { useEntryPanel, type EntryPanel } from "@/components/admin/record-panel/entry-menu";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { CancelClose } from "@/components/admin/ui/cancel-close";

/**
 * The one pattern for a list inside a record (HSA-504): members, names, credits, passages, places,
 * notes, mentions, contents, bill, lineup. A row has a line of its main fields, a one-line summary
 * that opens the row's other fields in place (one row open at a time), and one ⋯ keyboard menu:
 * the row's own actions, Cite this row, its notes, mentions and changes, Delete in red.
 *
 * HSA-528: where order matters, every row shows a drag handle and ↑ ↓ buttons, on every screen. The
 * handle drags by pointer events, so a finger drags too; Alt+↑/↓ on the handle or the summary
 * moves the row. A row that differs from the saved record (new, moved, changed) has the unsaved
 * fill and a green dot with its word, read from the draft (`changes`). No field holds a typed
 * order number.
 */

/** The row now open in a list: one at a time. */
const OpenRow = createContext<{
  open: string | null;
  setOpen: (key: string | null) => void;
} | null>(null);

/** How a row differs from the saved record: `rowChanges` in a record editor, the draft's marks in the show and lyric editors. */
export type RowMark = RowChange | ChangeKind;

type Side = "before" | "after";

/** The list's move and its drag in progress: the dragged row's index, how far it moved, and where it drops. */
interface ReorderState {
  move: (from: number, to: number) => void;
  drag: { from: number; dy: number; over: { index: number; side: Side } | null } | null;
  setDrag: (drag: ReorderState["drag"]) => void;
  /** The list's own rows, the dragged row left out: a drop lands only in its own list. */
  rows: (without: number) => HTMLElement[];
}
const Reorder = createContext<ReorderState | null>(null);
const Changes = createContext<ReadonlyMap<string, RowMark> | undefined>(undefined);
/** Tells the list which row the user moved by its ↑, ↓, handle or Alt+↑/↓. */
const MovedByHand = createContext<(key: string) => void>(() => {});

/** The changed rows of a list, or a function of the row the user moved last, so a swap marks that row. */
export type ListChanges = ReadonlyMap<string, RowMark> | ((moved: ReadonlySet<string>) => ReadonlyMap<string, RowMark>);

/**
 * A list of rows. `onReorder` turns on the drag handle. `changes` names the rows that differ from
 * the saved record, by row key, read from the draft. As a function, it gets the row the user moved
 * last: the draft alone cannot tell ↑ on one row from ↓ on its neighbour.
 */
export function RowList({ children, onReorder, label, changes }: { children: ReactNode; onReorder?: (from: number, to: number) => void; label?: string; changes?: ListChanges }) {
  const [open, setOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState<ReorderState["drag"]>(null);
  const [byHand, setByHand] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const rows = (without: number) => [...(list.current?.querySelectorAll<HTMLElement>(":scope > li[data-row-index]") ?? [])].filter((row) => row.dataset.rowIndex !== String(without));
  const marks = typeof changes === "function" ? changes(new Set(byHand === null ? [] : [byHand])) : changes;
  return (
    <OpenRow.Provider value={{ open, setOpen }}>
      <Reorder.Provider value={onReorder ? { move: onReorder, drag, setDrag, rows } : null}>
        <MovedByHand.Provider value={setByHand}>
        <Changes.Provider value={marks}>
          <ul ref={list} aria-label={label} className="flex flex-col gap-3">
            {children}
          </ul>
        </Changes.Provider>
        </MovedByHand.Provider>
      </Reorder.Provider>
    </OpenRow.Provider>
  );
}

const CHANGE_WORD: Record<RowMark, string> = { new: "new", moved: "moved", changed: "changed", removed: "removed" };

/**
 * The fill of a row with an unsaved change (HSA-528): the unsaved tint. The muted ink is a step
 * darker on it, so a hint keeps a contrast of 4.5:1. A removed row keeps its own mark.
 */
export const changedRowClass = (mark: RowMark | undefined) => (mark && mark !== "removed" ? "bg-unsaved-tint [--color-muted:#4b5563]" : "");

/** The green dot at the right of a changed row, after its word ("moved", "changed", "new"), so colour is not the only sign. */
export function ChangeDot({ mark }: { mark: RowMark | undefined }) {
  if (!mark || mark === "removed") return null;
  return (
    <span data-change={mark} className="inline-flex shrink-0 items-center gap-1 text-label font-semibold text-unsaved">
      {CHANGE_WORD[mark]}
      <span aria-hidden="true" className="size-2 rounded-full bg-unsaved" />
    </span>
  );
}

/** The ↑ and ↓ buttons of an ordered row: 44 × 40 px, the size a finger needs (HSA-528). */
export const MOVE_BUTTON =
  "inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-control border border-line bg-paper text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-ink";

/**
 * A row's ↑ and ↓ buttons (HSA-528), in the shared list and the setlist. After the render that
 * moved the row, the button used takes the focus again. When the move took the row to the top or
 * the bottom and that button is now disabled, the other arrow takes it: the focus never falls
 * back to the page. `keep` runs first on a click and on the focus (the setlist keeps the row unselected).
 */
export function MoveButtons({ name, canUp, canDown, onStep, keep }: { name: string; canUp: boolean; canDown: boolean; onStep: (direction: -1 | 1) => void; keep?: (event: SyntheticEvent) => void }) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const used = useRef<HTMLButtonElement | null>(null);
  // The move may land in a later render than the click, and both arrows wait while a draft is busy:
  // the check runs each time an arrow turns on or off, until the other arrow can take the focus.
  // It stops when the focus went to another control, so it never takes the focus from it.
  useEffect(() => {
    const first = used.current;
    if (!first) return;
    const active = document.activeElement;
    if (active !== null && active !== document.body && active !== up.current && active !== down.current) {
      used.current = null;
      return;
    }
    const other = first === up.current ? down.current : up.current;
    if (!first.disabled || !other || other.disabled) return;
    used.current = null;
    other.focus();
  }, [canUp, canDown]);
  const press = (event: SyntheticEvent, direction: -1 | 1) => {
    keep?.(event);
    used.current = event.currentTarget as HTMLButtonElement;
    onStep(direction);
  };
  return (
    <>
      <button ref={up} type="button" className={MOVE_BUTTON} aria-label={`Move up ${name}`} disabled={!canUp} onFocus={keep} onClick={(event) => press(event, -1)}>
        <span aria-hidden="true">↑</span>
      </button>
      <button ref={down} type="button" className={MOVE_BUTTON} aria-label={`Move down ${name}`} disabled={!canDown} onFocus={keep} onClick={(event) => press(event, 1)}>
        <span aria-hidden="true">↓</span>
      </button>
    </>
  );
}

/**
 * The 3 px gold line where a dragged row drops: in the gap above or below the row it drops beside.
 * The row is `relative`. `edge`: the rows touch (the setlist), so the line sits on the row's edge.
 */
export function DropLine({ side, edge = false }: { side: Side; edge?: boolean }) {
  const place = edge ? (side === "before" ? "-top-[2px]" : "-bottom-[2px]") : side === "before" ? "-top-[7px]" : "-bottom-[7px]";
  return <span aria-hidden="true" data-testid="drop-line" className={`pointer-events-none absolute inset-x-0 z-30 h-[3px] rounded-full bg-gold ${place}`} />;
}

/** The dragged row: white and raised. `liftedStyle` moves it with the pointer and tilts it. */
export const LIFTED_ROW = "rounded-card bg-paper shadow-raised";

/** The handle a row is dragged by (⠿): 40 px high, so a finger finds it. */
export const HANDLE = "inline-flex h-10 w-7 shrink-0 cursor-grab select-none items-center justify-center rounded-control text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ink";

interface RowProps {
  /** The row's key: the list opens one row at a time by it. */
  rowKey: string;
  /** The row's name in the menu and the buttons, for example "member 1". */
  name: string;
  /** Where the row stands in its list, for Move and drag. */
  index: number;
  count: number;
  /** The main fields, in the row's line. */
  children?: ReactNode;
  /** What a closed row says about the fields behind it. Empty: the button reads "Details". */
  summary?: string;
  /**
   * True: the summary is the row's line itself, and a tap on it opens the fields (a band's member,
   * HSA-536: "Robert Hunter · vocals, guitar · 1977–1978 ›"). Default: the summary is a small line under the fields.
   */
  lineSummary?: boolean;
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
  /** How the row differs from the saved record, when the list's `changes` does not say. */
  change?: RowMark;
  /**
   * True for a row the draft added (HSA-555): Cancel and × drop it, as Delete does. By default, a
   * row the list or `change` marks "new". A list with no marks passes it.
   */
  added?: boolean;
}

/**
 * The button that opens a row's fields: a small line under the row's fields, or the row's line
 * itself (`inLine`, a band's member: "Robert Hunter · vocals, guitar · 1977–1978 ›").
 */
function SummaryButton({ buttonRef, inLine, open, controls, name, summary, onClick }: { buttonRef: RefObject<HTMLButtonElement | null>; inLine: boolean; open: boolean; controls: string; name: string; summary: string; onClick: () => void }) {
  const words = summary === "" ? "Details" : summary;
  // The name holds the words the button shows (WCAG 2.5.3, label in name): "Details of Robert
  // Hunter: Robert Hunter · vocals · 1977–1978". With no summary it shows "Details", which the name holds.
  const label = summary === "" ? `Details of ${name}` : `Details of ${name}: ${summary}`;
  return (
    <button
      ref={buttonRef}
      type="button"
      className={inLine ? "flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-ink hover:underline" : "w-full min-w-0 text-left text-small text-muted underline-offset-2 hover:text-ink hover:underline"}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      onClick={onClick}
    >
      {inLine ? (
        <>
          <span className="min-w-0 break-words">{words}</span>
          <span aria-hidden="true" className="text-muted">
            {open ? "‹" : "›"}
          </span>
        </>
      ) : (
        words
      )}
    </button>
  );
}

/** One row of a `RowList`. */
export function ListRow({ rowKey, name, index, count, children, summary = "", lineSummary = false, details, refused, onMove, actions = [], onCite, panel, onDelete, blocked, disabled, className = "", after, change, added }: RowProps) {
  const ctx = useContext(OpenRow);
  const reorder = useContext(Reorder);
  const listChanges = useContext(Changes);
  const movedByHand = useContext(MovedByHand);
  const mark = change ?? listChanges?.get(rowKey);
  // A new row is a box the curator opened: Cancel and × take it back out of the draft (HSA-555).
  const cancel = (added ?? mark === "new") && onDelete && !blocked ? onDelete : undefined;
  const detailsId = useId();
  /** Move this row by hand: the list marks it, not the neighbour it swapped with. */
  const moveTo = (to: number) => {
    movedByHand(rowKey);
    onMove?.(to);
  };
  const drag = usePointerDrag({
    disabled: disabled || !reorder,
    rows: () => reorder?.rows(index) ?? [],
    onStep: (step) => reorder?.setDrag(step && { from: index, dy: step.dy, over: step.over && { index: Number(step.over.element.dataset.rowIndex), side: step.over.side } }),
    onDrop: (at) => {
      const to = dropIndex(index, Number(at.element.dataset.rowIndex), at.side);
      if (to === index) return;
      movedByHand(rowKey);
      reorder?.move(index, to);
    },
  });
  const lifted = reorder?.drag?.from === index ? reorder.drag : null;
  const dropSide = reorder?.drag?.over?.index === index ? reorder.drag.over.side : null;
  const summaryButton = useRef<HTMLButtonElement>(null);
  const summaryButtonOf = (inLine: boolean) => <SummaryButton buttonRef={summaryButton} inLine={inLine} open={open} controls={detailsId} name={name} summary={summary} onClick={() => toggle()} />;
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
  function toggle() {
    if (open) {
      setForced(false);
      if (ctx?.open === rowKey) ctx.setOpen(null);
    } else ctx?.setOpen(rowKey);
  }
  // Move up and Move down are the row's own ↑ ↓ buttons (HSA-528), not menu items.
  const items: MenuItem[] = [...actions];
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
    if (to >= 0 && to < count) moveTo(to);
  }

  return (
    <li
      data-row-index={index}
      data-change={mark && mark !== "removed" ? mark : undefined}
      className={`relative min-w-0 border-t border-line pt-3 first:border-t-0 first:pt-0 flex min-h-12 flex-wrap items-end gap-x-3 gap-y-2 ${mark === "removed" ? `${markClass(mark)} pl-2` : mark ? `${changedRowClass(mark)} -mx-2 rounded-control px-2 pb-1` : ""} ${lifted ? LIFTED_ROW : ""} ${className}`}
      style={lifted ? liftedStyle(lifted.dy) : undefined}
      onKeyDown={onKey}
    >
      {dropSide ? <DropLine side={dropSide} /> : null}
      {reorder ? (
        // The handle takes the focus, so Alt+↑/↓ also works on a row with no summary.
        <span
          ref={handle}
          role="img"
          tabIndex={0}
          aria-label={`Drag ${name}`}
          title="Drag to move, or press Alt and ↑ or ↓ here"
          className={`${HANDLE} self-center`}
          {...drag}
        >
          ⠿
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-x-3 gap-y-2">
        {details && lineSummary ? summaryButtonOf(true) : null}
        {children}
      </div>
      <span className="ml-auto flex shrink-0 items-center gap-2 self-end pb-0.5">
        {mark === "removed" ? <MarkWord kind={mark} /> : <ChangeDot mark={mark} />}
        {blocked ? <span className="max-w-64 text-small text-muted">{blocked}</span> : null}
        {cancel ? <CancelClose cancelName={`Cancel ${name}`} closeWords={`Close ${name} without saving`} disabled={disabled} onCancel={cancel} /> : null}
        {onMove ? <MoveButtons name={name} canUp={!disabled && index > 0} canDown={!disabled && index < count - 1} onStep={(direction) => moveTo(index + direction)} /> : null}
        {items.length > 0 ? <MoreMenu name={name} items={items} disabled={disabled} buttonRef={record.button} /> : null}
      </span>
      {details ? (
        <>
          {lineSummary ? null : summaryButtonOf(false)}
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
