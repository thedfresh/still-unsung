"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BOX_TOP_CLASS, CloseButton } from "@/components/admin/ui/close-button";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";

/**
 * The record panel and its footer, for a stored entry; null while the entry has no panel (it is new).
 * A node gets a Close button after it. A function gets the close callback and places the button itself
 * (the show editor puts it in the record footer).
 */
export type EntryPanel = ReactNode | ((close: () => void) => ReactNode) | null;

/**
 * The "Notes, mentions and changes" item of an entry's ⋯ menu, and the box it opens in place, under
 * the line, not in a modal. Opening moves the focus into the box; Close and Esc return it to the ⋯
 * button, which `button` names. `EntryMenu` and a `ListRow` with a `panel` use it.
 */
export function useEntryPanel(name: string, panel: EntryPanel | undefined) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) section.current?.focus();
    else if (wasOpen.current) button.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const close = () => setOpen(false);
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    close();
  };
  const items: MenuItem[] = panel ? [{ label: open ? `Close the notes, mentions and changes of ${name}` : "Notes, mentions and changes", onSelect: () => setOpen(!open) }] : [];
  const box =
    open && panel ? (
      <section ref={section} tabIndex={-1} onKeyDown={onKey} aria-label={`Notes, mentions and changes of ${name}`} className={`${BOX_TOP_CLASS} flex w-full basis-full flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3 text-base font-normal`}>
        <CloseButton title={`Notes, mentions and changes of ${name}`} onClose={close} />
        {typeof panel === "function" ? panel(close) : panel}
      </section>
    ) : null;
  return { button, items, box };
}

interface Props {
  /** The entry in words: "More for <name>", "Notes, mentions and changes of <name>". */
  name: string;
  disabled?: boolean;
  /** The entry's own actions, before "Notes, mentions and changes". */
  actions?: MenuItem[];
  panel: EntryPanel;
}

/**
 * The shared entry ⋯ (HSA-352, shared HSA-370): a menu at the end of an entry's line, for an entry
 * that is not a row of a `RowList` (a lineup line). "Notes, mentions and changes" opens the entry's
 * record panel in place (`useEntryPanel`). A row of a `RowList` gives its panel to `ListRow`
 * instead, so the row keeps one ⋯ menu.
 */
export function EntryMenu({ name, disabled, actions = [], panel }: Props) {
  const { button, items, box } = useEntryPanel(name, panel);
  const all = [...actions, ...items];
  if (all.length === 0) return null;
  return (
    <>
      <MoreMenu name={name} items={all} disabled={disabled} buttonRef={button} />
      {box}
    </>
  );
}
