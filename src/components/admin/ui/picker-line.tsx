"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconAction } from "@/components/admin/ui/icon-action";
import { LINE_LABEL_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { LABELS_LEFT_GRID } from "@/components/admin/show-editor/labels-left";
import { useLabelsLeft } from "./compact";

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
  // In a group of a record page (HSA-517) the label takes the fact line's column, left of the pick and the search.
  const left = useLabelsLeft();
  const line = (
    <div className="flex min-w-0 flex-col gap-1" data-picker={left ? undefined : word}>
      <div hidden={open} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small">
        {left ? null : <span className="font-semibold text-body">{label}:</span>}
        {chosen !== null ? <span className="min-w-0 break-words">{chosen}</span> : <span className="text-muted">{emptyText || "None"}</span>}
        {chosen !== null && onClear ? <IconAction icon="remove" words={`Clear ${word}`} onClick={onClear} /> : null}
        <button ref={find} type="button" onClick={() => onOpenChange(true)} aria-expanded={open} className={TEXT_BUTTON_CLASS}>
          Find {word}
        </button>
        {after}
      </div>
      <div ref={field} hidden={!open}>
        {search}
      </div>
    </div>
  );
  if (!left) return line;
  return (
    <div className={LABELS_LEFT_GRID} data-picker={word}>
      <span className={`${LINE_LABEL_CLASS} self-start`}>{label}</span>
      {line}
    </div>
  );
}
