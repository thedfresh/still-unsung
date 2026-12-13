"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useCloseOutside } from "@/components/admin/ui/use-close-outside";
import { BUTTON_CLASS, ROW_CONTROL_CLASS } from "./styles";

const BUTTON = BUTTON_CLASS.secondary;
const ROW_CONTROL = ROW_CONTROL_CLASS;

export interface MenuItem {
  label: string;
  onSelect: () => void;
  /** A destructive action: shown in red, with its icon (HSA-437: "Delete this work…"). */
  danger?: { icon: ReactNode };
}

interface Props {
  /** The accessible name of the menu button, for example "More for segment 2". */
  label: string;
  /** What the button shows. */
  children: ReactNode;
  items: MenuItem[];
  disabled?: boolean;
  /** The menu button's class; a full-size button by default. */
  buttonClass?: string;
  /** The menu button, for a caller that returns the focus to it. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

/** The compact ⋯ menu at the end of a line: "More for <name>". A setlist row and an entry of the show (HSA-352) use it. */
export function MoreMenu({ name, items, disabled, buttonRef }: { name: string; items: MenuItem[]; disabled?: boolean; buttonRef?: RefObject<HTMLButtonElement | null> }) {
  return (
    <RowMenu label={`More for ${name}`} items={items} disabled={disabled} buttonClass={ROW_CONTROL} buttonRef={buttonRef}>
      <span aria-hidden="true">⋯</span>
    </RowMenu>
  );
}

/** The full-size ⋯ menu of a record's header (a work, a show): "More for <name>", with a status (the "Copied" note) beside it. */
export function HeaderMenu({ label, items, status, disabled, buttonRef }: { label: string; items: MenuItem[]; status: ReactNode; disabled?: boolean; buttonRef?: RefObject<HTMLButtonElement | null> }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <RowMenu label={label} items={items} disabled={disabled} buttonRef={buttonRef}>
        <span aria-hidden="true">⋯</span>
      </RowMenu>
      {status}
    </span>
  );
}

/**
 * A menu button: a real button that opens a list of actions. Keys: Enter, Space and ↓ open it
 * on the first action, ↑ on the last; ↑ ↓ Home End move; Escape closes and returns to the
 * button; Tab and a click outside close it.
 */
export function RowMenu({ label, children, items, disabled, buttonClass = BUTTON, buttonRef }: Props) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<"first" | "last">("first");
  const wrap = useRef<HTMLDivElement>(null);
  const own = useRef<HTMLButtonElement>(null);
  const button = buttonRef ?? own;
  const menuId = useId();
  const entries = () => Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    const all = entries();
    (start === "last" ? all.at(-1) : all[0])?.focus();
  }, [open, start]);

  useCloseOutside(wrap, open, setOpen);

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    setStart(event.key === "ArrowUp" ? "last" : "first");
    setOpen(true);
  }

  function onMenuKey(event: KeyboardEvent<HTMLUListElement>) {
    const all = entries();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      event.preventDefault();
      all[(i + all.length) % all.length]?.focus();
    };
    if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(all.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === "Tab") setOpen(false);
  }

  function choose(item: MenuItem) {
    setOpen(false);
    item.onSelect();
    // An action that asks for the focus elsewhere keeps it. Otherwise the button takes it back.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body || document.activeElement === null) button.current?.focus();
    });
  }

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        className={buttonClass}
        onClick={() => {
          setStart("first");
          setOpen((o) => !o);
        }}
        onKeyDown={onButtonKey}
      >
        {children}
      </button>
      {open ? (
        <ul id={menuId} role="menu" aria-label={label} onKeyDown={onMenuKey} className="absolute right-0 z-30 mt-1 flex min-w-56 flex-col rounded-control border-2 border-ink bg-paper py-1 shadow-card">
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={`flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface focus-visible:bg-surface ${item.danger ? "font-semibold text-danger" : ""}`}
                onClick={() => choose(item)}
              >
                {item.danger?.icon}
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
