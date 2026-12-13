"use client";

import { useId, useState, type ReactNode } from "react";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";

/** The row of a list in an editor card: at least 48 px high, its controls in one wrapping line. */
export const ROW_LINE = "flex min-h-12 flex-wrap items-end gap-x-3 gap-y-2";

/**
 * The ⋯ of a row (HSA-449): a button that opens the row's less-used fields in place, under the
 * row. It is a real button, always visible, with the row's name in its accessible name. `children`
 * is what opens; `bar` is the row's other end controls (a Remove button) that sit beside the ⋯.
 */
export function RowMore({ name, bar, children }: { name: string; bar?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <>
      <span className="ml-auto flex shrink-0 items-center gap-1 self-end pb-0.5">
        <button
          type="button"
          className={`${BUTTON_CLASS.secondary} min-w-11 px-3`}
          aria-expanded={open}
          aria-controls={panel}
          aria-label={`More for ${name}`}
          onClick={() => setOpen((on) => !on)}
        >
          <span aria-hidden="true">⋯</span>
        </button>
        {bar}
      </span>
      <div id={panel} hidden={!open} className="flex w-full min-w-0 basis-full flex-col gap-3 border-t border-line pt-3">
        {open ? children : null}
      </div>
    </>
  );
}
