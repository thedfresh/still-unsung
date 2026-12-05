"use client";

import { useState } from "react";
import { useEditor } from "./editor-context";
import { MoreMenu } from "./row-menu";
import { ShowPanel } from "./show-panel";

/** A stored entry of the show, as the menu needs it: its key in the draft, and whether it saved. */
interface Entry {
  key: string;
  id: number | null;
  removed?: boolean;
}

/**
 * The ⋯ menu at the end of an entry's line (HSA-352): a bill row, a lineup entry (show, set or
 * row level) or a singer entry. "Notes, mentions and changes" opens the shared record panel of
 * the entry in place, under the line, not in a modal. The entry's cite mark stays on the line.
 * Only a stored entry has a panel, so a new or removed entry has no menu. In a line that wraps,
 * the panel takes a line of its own.
 */
export function EntryMenu({ entry, name }: { entry: Entry | undefined; name: string }) {
  const { pending } = useEditor();
  const [open, setOpen] = useState(false);
  if (!entry || entry.id === null || entry.removed) return null;
  const items = [{ label: open ? `Close the notes, mentions and changes of ${name}` : "Notes, mentions and changes", onSelect: () => setOpen(!open) }];
  return (
    <>
      <MoreMenu name={name} items={items} disabled={pending} />
      {open ? (
        <section aria-label={`Notes, mentions and changes of ${name}`} className="flex w-full basis-full flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3 text-base font-normal">
          <ShowPanel recordKey={entry.key} name={name} changesHeading="Changes to this entry" />
          <button type="button" className="self-start underline" onClick={() => setOpen(false)}>
            Close the notes, mentions and changes of {name}
          </button>
        </section>
      ) : null}
    </>
  );
}
