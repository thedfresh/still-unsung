"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconAction } from "@/components/admin/ui/icon-action";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";

interface Props {
  /** The field name, for example "Work". */
  label: string;
  /** The record in the button and search words ("person"). */
  word: string;
  /** The picked record: a link, or its text. Null when nothing is picked. */
  chosen: ReactNode | null;
  /** What "none" says: shown in grey when nothing is picked. */
  emptyText: string;
  /** A × clears the pick. */
  onClear?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What follows the line's controls: how sure, a cite mark. */
  after?: ReactNode;
  /** The search field. It stays mounted while the line is closed, so the typed text survives. */
  search: ReactNode;
}

/**
 * The one line of every picker (HSA-504): the label, the picked record as a link with × to clear,
 * or "None" in grey. One click on "Find …" turns the line into the search field, in place. The
 * record picker and the recording picker both draw it.
 *
 * The focus follows the line. When the search opens, the cursor goes into its field. When it
 * closes (a pick, "+ New" or Escape), the focus returns to the line's "Find …" button.
 */
export function PickerLine({ label, word, chosen, emptyText, onClear, open, onOpenChange, after, search }: Props) {
  const find = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLDivElement>(null);
  // Only a change of `open` moves the focus, not the first render.
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    if (open) field.current?.querySelector<HTMLInputElement>("input")?.focus();
    else find.current?.focus();
  }, [open]);
  return (
    <div className="flex min-w-0 flex-col gap-1" data-picker={word}>
      <div hidden={open} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small">
        <span className="font-semibold text-body">{label}:</span>
        {chosen !== null ? <span className="min-w-0 break-words">{chosen}</span> : <span className="text-muted">{emptyText || "None"}</span>}
        {chosen !== null && onClear ? <IconAction icon="remove" words={`Clear ${word}`} onClick={onClear} /> : null}
        <button ref={find} type="button" onClick={() => onOpenChange(true)} aria-expanded={open} className={TEXT_BUTTON_CLASS}>
          Find {word}
        </button>
        {after}
      </div>
      {/* Cancel and × close the search and return to the line, as Escape does (HSA-553). */}
      <div ref={field} hidden={!open} className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">{search}</div>
        <button type="button" onClick={() => onOpenChange(false)} className={TEXT_BUTTON_CLASS}>
          Cancel
        </button>
        <IconAction icon="remove" words={`Close the search for ${word}`} onClick={() => onOpenChange(false)} />
      </div>
    </div>
  );
}
