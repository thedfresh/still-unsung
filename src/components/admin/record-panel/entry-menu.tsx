"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";

interface Props {
  /** The entry in words: "More for <name>", "Notes, mentions and changes of <name>". */
  name: string;
  disabled?: boolean;
  /** The entry's own actions, before "Notes, mentions and changes" (a lyric place: insert, move, split, join, remove). */
  actions?: MenuItem[];
  /**
   * The record panel and its footer, for a stored entry; null while the entry has no panel (it is new).
   * A node gets a Close button after it. A function gets the close callback and places the button itself
   * (the show editor puts it in the record footer).
   */
  panel: ReactNode | ((close: () => void) => ReactNode) | null;
}

/**
 * The shared entry ⋯ (HSA-352, shared HSA-370): a menu at the end of an entry's line. "Notes,
 * mentions and changes" opens the entry's record panel in place, under the line, not in a modal.
 * Opening moves the focus into the panel; Close and Esc return it to the ⋯ button. A show's bill
 * row, lineup entry and singer entry use it, and a place of a version on the lyric page.
 */
export function EntryMenu({ name, disabled, actions = [], panel }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);
  // Opening moves the focus into the panel; closing returns it to the ⋯ button.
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
  const items = [...actions, ...(panel ? [{ label: open ? `Close the notes, mentions and changes of ${name}` : "Notes, mentions and changes", onSelect: () => setOpen(!open) }] : [])];
  if (items.length === 0) return null;
  return (
    <>
      <MoreMenu name={name} items={items} disabled={disabled} buttonRef={button} />
      {open && panel ? (
        <section ref={section} tabIndex={-1} onKeyDown={onKey} aria-label={`Notes, mentions and changes of ${name}`} className="flex w-full basis-full flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3 text-base font-normal">
          {typeof panel === "function" ? (
            panel(close)
          ) : (
            <>
              {panel}
              <button type="button" className="self-start underline" onClick={close}>
                Close the notes, mentions and changes of {name}
              </button>
            </>
          )}
        </section>
      ) : null}
    </>
  );
}
