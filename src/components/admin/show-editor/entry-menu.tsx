"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { PanelFields } from "@/lib/records/edit-types";
import { pageOf, patchEntryPage } from "@/lib/shows/draft-entry-page";
import { useEditor } from "./editor-context";
import { RecordFooter } from "./record-footer";
import { MoreMenu } from "./row-menu";
import { ShowPanel } from "./show-panel";

/** A stored entry of the show, as the menu needs it: its key in the draft, whether it saved, its page text and public mark. */
interface Entry extends Partial<PanelFields> {
  key: string;
  id: number | null;
  removed?: boolean;
}

/**
 * The ⋯ menu at the end of an entry's line (HSA-352): a bill row, a lineup entry (show, set or
 * row level) or a singer entry. "Notes, mentions and changes" opens the shared record panel of
 * the entry in place, under the line, not in a modal. The entry's cite mark stays on the line.
 * Only a stored entry has a panel, so a new or removed entry has no menu. In a line that wraps,
 * the panel takes a line of its own. Opening moves the focus into the panel; Close and Esc return it to the ⋯ button.
 * The panel ends with the entry's record footer (HSA-358): the public mark and the page text.
 */
export function EntryMenu({ entry, name }: { entry: Entry | undefined; name: string }) {
  const { pending, update } = useEditor();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  // Opening moves the focus into the panel, so a keyboard user lands on what opened.
  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);
  /** Close the panel and return the focus to the ⋯ button. */
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    close();
  };
  if (!entry || entry.id === null || entry.removed) return null;
  const items = [{ label: open ? `Close the notes, mentions and changes of ${name}` : "Notes, mentions and changes", onSelect: () => setOpen(!open) }];
  return (
    <>
      <MoreMenu name={name} items={items} disabled={pending} buttonRef={button} />
      {open ? (
        <section ref={panel} tabIndex={-1} onKeyDown={onKey} aria-label={`Notes, mentions and changes of ${name}`} className="flex w-full basis-full flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3 text-base font-normal">
          <ShowPanel recordKey={entry.key} name={name} changesHeading="Changes to this entry" />
          <RecordFooter name={name} value={pageOf(entry)} onChange={(patch) => update((d) => patchEntryPage(d, entry.key, patch))}>
            <button type="button" className="underline" onClick={close}>
              Close the notes, mentions and changes of {name}
            </button>
          </RecordFooter>
        </section>
      ) : null}
    </>
  );
}
