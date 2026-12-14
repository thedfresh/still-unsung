"use client";

import type { ReactNode, RefObject } from "react";
import { CloseButton } from "@/components/admin/ui/close-button";

/** The id of the show's History drawer (HSA-517). */
export const HISTORY_ID = "show-editor-history";

/** The drawer's title, which its × reads: "Close: History of the show". */
export const HISTORY_TITLE = "History of the show";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The drawer's box, so the editor can move the focus into it. */
  boxRef: RefObject<HTMLElement | null>;
  /** The box's classes: hidden while closed; open, over the setlist. */
  className: string;
  children: ReactNode;
}

/**
 * The show's History drawer (HSA-357, HSA-517): every saved change to the show and its records,
 * with Undo. The header's ⋯ menu opens it ("History", "Changes to this show"), as does a
 * "Changes to this …" link of a set or a row. It lies over the setlist, on the right; the shared
 * × in its top-right corner and Escape close it. The show's old-site entry and stored facts are
 * groups of the show's facts, not a side column.
 */
export function HistoryDrawer({ open, onClose, boxRef, className, children }: Props) {
  return (
    <section
      ref={boxRef}
      id={HISTORY_ID}
      role="dialog"
      aria-label={HISTORY_TITLE}
      className={className}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {open ? (
        <div className="relative flex flex-col gap-3 pt-12">
          <CloseButton title={HISTORY_TITLE} onClose={onClose} />
          {children}
        </div>
      ) : null}
    </section>
  );
}
