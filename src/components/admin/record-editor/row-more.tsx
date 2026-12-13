"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";

/** The row of a list in an editor card: at least 48 px high, its controls in one wrapping line. */
export const ROW_LINE = "flex min-h-12 flex-wrap items-end gap-x-3 gap-y-2";

/**
 * What the last save refusal said, as one string (empty when nothing is refused). The editor form
 * gives it; a ⋯ row that holds a refused field opens when it changes (HSA-449).
 */
export const SaveRefusal = createContext("");

/** A short line for a closed row: the parts joined, or an empty string for none. */
export const summaryOf = (parts: Array<string | null | false>): string => parts.filter(Boolean).join(" · ");

/**
 * The ⋯ of a row (HSA-449): a button that opens the row's less-used fields in place, under the
 * row. It is a real button, always visible, with the row's name in its accessible name.
 * - `children` is what opens.
 * - `bar` is the row's other end controls (a Remove button) beside the ⋯.
 * - `summary` is what a closed row says about the fields behind the ⋯.
 * - `refused` says that a field behind the ⋯ is wrong: a save refusal then opens the row.
 */
export function RowMore({ name, bar, summary = "", refused, children }: { name: string; bar?: ReactNode; summary?: string; refused?: () => boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const refusal = useContext(SaveRefusal);
  // Only a new refusal opens the row, not each render: the state adjusts while rendering.
  const [seen, setSeen] = useState(refusal);
  if (refusal !== seen) {
    setSeen(refusal);
    if (refusal !== "" && refused?.()) setOpen(true);
  }
  return (
    <>
      {/* The gap is wider than the × hit area's reach (8 px), so the two hit areas never overlap. */}
      <span className="ml-auto flex shrink-0 items-center gap-3 self-end pb-0.5">
        <button
          type="button"
          className={`${BUTTON_CLASS.secondary} min-h-11 min-w-11 px-3`}
          aria-expanded={open}
          aria-controls={panel}
          aria-label={`More for ${name}`}
          onClick={() => setOpen((on) => !on)}
        >
          <span aria-hidden="true">⋯</span>
        </button>
        {bar}
      </span>
      {open || summary === "" ? null : <p className="w-full min-w-0 text-small text-muted">{summary}</p>}
      <div id={panel} hidden={!open} className="flex w-full min-w-0 basis-full flex-col gap-3 border-t border-line pt-3">
        {open ? children : null}
      </div>
    </>
  );
}
