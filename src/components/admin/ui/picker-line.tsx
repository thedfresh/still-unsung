"use client";

import type { ReactNode } from "react";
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
 */
export function PickerLine({ label, word, chosen, emptyText, onClear, open, onOpenChange, after, search }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-1" data-picker={word}>
      <div hidden={open} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small">
        <span className="font-semibold text-body">{label}:</span>
        {chosen !== null ? <span className="min-w-0 break-words">{chosen}</span> : <span className="text-muted">{emptyText || "None"}</span>}
        {chosen !== null && onClear ? <IconAction icon="remove" words={`Clear ${word}`} onClick={onClear} /> : null}
        <button type="button" onClick={() => onOpenChange(true)} aria-expanded={open} className={TEXT_BUTTON_CLASS}>
          Find {word}
        </button>
        {after}
      </div>
      <div hidden={!open}>{search}</div>
    </div>
  );
}
