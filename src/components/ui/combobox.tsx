"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * One suggestion of a combobox. `key` is unique in the list; `detail` is a small second line or a
 * kind word; `count` is a number at the right of the name, on a phone too (HSA-679). `group` is a heading ("Songs") that shows above the first option of a run with it.
 */
export interface ComboOption {
  key: string;
  label: string;
  detail?: string;
  count?: number;
  group?: string;
}

/** Wait this long after the last key before asking for matches (one request per pause). */
export const SUGGEST_WAIT_MS = 150;

/**
 * The matches for the typed text, asked for after a short pause. A newer text drops an older answer.
 * `items` is null while the answer for the current text is on its way, and always null for a blank
 * text. An answer for older text is never returned (HSA-421): a key or a click cannot pick from a
 * list that does not match the box. The list closes for a moment while a newer answer loads.
 */
export function useSuggestions<T>(text: string, fetcher: (text: string, signal: AbortSignal) => Promise<T[]>, wait = SUGGEST_WAIT_MS): { items: T[] | null; problem: string | null } {
  const [got, setGot] = useState<{ text: string; items: T[] | null; problem: string | null }>({ text: "", items: null, problem: null });
  const latest = useRef(fetcher);
  useEffect(() => {
    latest.current = fetcher;
  });
  const blank = text.trim() === "";
  useEffect(() => {
    if (blank) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      latest
        .current(text, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) setGot({ text, items, problem: null });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setGot({ text, items: null, problem: error instanceof Error ? error.message : "The search failed." });
        });
    }, wait);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, blank, wait]);
  return blank || got.text !== text ? { items: null, problem: null } : { items: got.items, problem: got.problem };
}

/** An option's layout: its detail under the name on a phone, at the right on a wider screen; a count is always at the right. */
const DETAIL_ROW = "flex-col justify-center gap-0.5 sm:flex-row sm:flex-wrap sm:content-center sm:items-baseline sm:justify-between sm:gap-3";
const COUNT_ROW = "items-center justify-between gap-3";

/** The height kept clear at the top of the list for the fixed group header, so a row reached by key never hides behind it. */
const HEADER_CLEARANCE = "scroll-pt-8";

/**
 * A group of options: a full-width tinted header that stays at the top of the list while its group
 * scrolls (the next header pushes it away), and the names under it indented. The inner list is a
 * `group` named by its header, so a screen reader says which group a name is in. The header is not
 * an option: it cannot be picked or highlighted, and the arrow keys never stop on it (HSA-683).
 */
function GroupBlock({ group, children }: { group: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <li role="presentation" className="flex flex-col">
      <div id={headingId} role="presentation" className="sticky -top-1 z-10 -mx-1 bg-sand px-3 py-1 text-[0.75rem] font-semibold uppercase leading-5 tracking-wide text-ink">
        {group}
      </div>
      <ul role="group" aria-labelledby={headingId} className="flex flex-col pl-3">
        {children}
      </ul>
    </li>
  );
}

interface Props {
  /** The input's ID: the caller's label points at it. */
  id: string;
  /** The form field name, when the box is part of a plain form (the header box sends `q`). */
  name?: string;
  value: string;
  onValueChange: (text: string) => void;
  /** The matches for `value`, or null before they are known. The caller adds a last choice such as "+ new …". */
  options: ComboOption[] | null;
  /** A pick, by click, tap or Enter. The list closes. */
  onSelect: (option: ComboOption) => void;
  /** The name of the list for a screen reader. */
  listLabel: string;
  /** Shown instead of the list when `options` is empty. */
  emptyText?: string;
  /** A problem of the search, shown under the box. */
  problem?: string | null;
  inputClassName: string;
  maxLength?: number;
  placeholder?: string;
  type?: "search" | "text";
  /** Content after the input inside the box's frame, for example the header's search icon. */
  children?: ReactNode;
  /** Content after the input, for example the homepage box's Search button. */
  after?: ReactNode;
  /** The list shows with no text typed too: a short list the caller holds, such as a work's passages (HSA-513). */
  listWhenEmpty?: boolean;
}

/**
 * One predictive drop-down for every search box that picks a record (HSA-406): the header search and
 * the admin record pickers. Matches show under the box as you type; the arrow keys, Enter and a tap
 * pick one; Escape closes. The focus stays in the box: the list is a listbox the box controls, and
 * the active option is announced through `aria-activedescendant`.
 */
export function Combobox({ id, name, value, onValueChange, options, onSelect, listLabel, emptyText, problem, inputClassName, maxLength = 100, placeholder, type = "search", children, after, listWhenEmpty = false }: Props) {
  const listId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useRef<HTMLUListElement>(null);
  const [above, setAbove] = useState(false);

  // A press anywhere outside the box closes the list (HSA-405).
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!frame.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const shown = open && (listWhenEmpty || value.trim() !== "") && options !== null;
  const rows = shown ? options : [];
  const current = active >= 0 && active < rows.length ? active : -1;

  // In a dialog (it scrolls and clips), a list that does not fit below the box opens above it when there is more room there.
  useLayoutEffect(() => {
    const box = frame.current;
    const clip = box?.closest("dialog")?.getBoundingClientRect();
    if (!shown || !box || !clip || !list.current) return;
    const field = box.getBoundingClientRect();
    const below = clip.bottom - field.bottom;
    setAbove(below < list.current.offsetHeight + 8 && field.top - clip.top > below);
  }, [shown, options]);

  // A row reached with the arrow keys scrolls into view, below the fixed group header.
  useEffect(() => {
    if (current >= 0) document.getElementById(`${listId}-${current}`)?.scrollIntoView?.({ block: "nearest" });
  }, [current, listId]);

  function renderOption(option: ComboOption, index: number) {
    return (
      <li
        key={option.key}
        id={`${listId}-${index}`}
        role="option"
        aria-selected={index === current}
        onClick={() => choose(option)}
        className={`flex min-h-11 cursor-pointer hover:bg-band-bg rounded-control px-2 py-1 text-small text-ink ${option.count === undefined ? DETAIL_ROW : COUNT_ROW} ${index === current ? "bg-band-bg" : ""}`}
      >
        <span className="min-w-0 break-words">{option.label}</span>
        {option.count === undefined ? null : <span className="text-body tabular-nums">{option.count}</span>}
        {option.detail ? <span className="text-body">{option.detail}</span> : null}
      </li>
    );
  }

  /** The options in order; a run with the same `group` goes under one header. */
  function renderOptions(): ReactNode[] {
    const all = options ?? [];
    const out: ReactNode[] = [];
    let index = 0;
    while (index < all.length) {
      const first = all[index];
      if (!first.group) {
        out.push(renderOption(first, index));
        index += 1;
        continue;
      }
      const start = index;
      const run: ReactNode[] = [];
      while (index < all.length && all[index].group === first.group) {
        run.push(renderOption(all[index], index));
        index += 1;
      }
      out.push(
        <GroupBlock key={`group-${start}`} group={first.group}>
          {run}
        </GroupBlock>,
      );
    }
    return out;
  }

  function choose(option: ComboOption) {
    setOpen(false);
    setActive(-1);
    onSelect(option);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      // An open list takes the key. Without this, the same key also cancels a dialog the box is in.
      if (shown) event.preventDefault();
      setOpen(false);
      setActive(-1);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!options || options.length === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(current < 0 ? (step === 1 ? 0 : options.length - 1) : (current + step + options.length) % options.length);
    } else if (event.key === "Enter") {
      // Enter on an active option picks it. With none active, only a box that is a plain form field
      // (it has a `name`, like the header box) lets Enter submit its form: a picker inside an editor
      // must never save the record.
      if (current >= 0) {
        event.preventDefault();
        choose(rows[current]);
      } else if (!name) {
        event.preventDefault();
      }
    }
  }

  return (
    <div
      ref={frame}
      className="relative w-full min-w-0"
      onBlur={(event) => {
        // Close only when focus moves to something outside the box. Safari gives a tapped option no
        // focus, so its blur has no target: closing then would drop the tap (HSA-405). A press
        // outside the box closes the list instead (the effect above).
        const next = event.relatedTarget;
        if (next && !frame.current?.contains(next as Node)) setOpen(false);
      }}
    >
      {children}
      <input
        id={id}
        name={name}
        type={type}
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={current >= 0 ? `${listId}-${current}` : undefined}
        value={value}
        maxLength={maxLength}
        autoComplete="off"
        placeholder={placeholder}
        onChange={(event) => {
          onValueChange(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={inputClassName}
      />
      {after}
      {problem ? (
        <p role="alert" className="mt-1 text-small font-semibold text-danger">
          {problem}
        </p>
      ) : null}
      {/* A press on the list keeps the focus in the box, so the pick lands before any blur. */}
      <div role="presentation" onMouseDown={(event) => event.preventDefault()}>
        {shown && options.length === 0 && emptyText ? (
          <p role="status" className="absolute left-0 right-0 top-full z-10 mt-1 rounded-card border border-line bg-paper p-3 text-small text-body shadow-raised">
            {emptyText}
          </p>
        ) : null}
        {shown && options.length > 0 ? (
          <ul ref={list} id={listId} role="listbox" aria-label={listLabel} className={`absolute left-0 right-0 z-10 flex ${above ? "bottom-full mb-1" : "top-full mt-1"} max-h-80 flex-col overflow-y-auto ${HEADER_CLEARANCE} rounded-card border border-line bg-paper p-1 shadow-raised`}>
            {renderOptions()}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
