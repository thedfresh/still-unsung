"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFrameHeading } from "@/components/admin/admin-frame-context";

/**
 * The layer of a list that lies over the record (HSA-439). It is above the show editor's header
 * (z-30) and its drawers (z-40). One value, so every folded list has the same layer.
 */
export const OVERLAY_Z_CLASS = "split:z-50";

/** The marks of the strip button and the list pane: the hook finds them for the focus and the outside click. */
export const FOLD_BUTTON_ATTR = "data-fold-button";
export const FOLD_LIST_ATTR = "data-fold-list";

/** What `PaneGrid` needs to draw a list as a 44 px strip: its state. */
export interface PaneFold {
  /** The list is open again from 1800 px, as the screen has room beside the record. */
  wide: boolean;
  open: boolean;
  onToggle: () => void;
}

/**
 * The state of a folded list (HSA-439), shared by the catalogue's lyrics page and the shows. The
 * strip button opens the list over the record and closes it. Escape closes it and returns the
 * focus to the button, and so does a click outside the list. After a row pick, the focus moves to
 * the record pane, when the page has told the frame its title. The list stays mounted, so its search, page and scroll hold. A new page folds
 * the list again.
 */
export function usePaneFold(foldable: boolean, wide: boolean): PaneFold | undefined {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = foldable && openOn === pathname;
  const openedOn = useRef<string | null>(null);
  const setOpen = useCallback((next: boolean) => setOpenOn(next ? pathname : null), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Escape in the list's search box closes its suggestions, not the list (HSA-451).
      if (event.defaultPrevented) return;
      // Escape in a text or search box clears or leaves the box; it does not close the list.
      if ((event.target as Element | null)?.closest?.('[role="listbox"], [role="combobox"][aria-expanded="true"], textarea, input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"])')) return;
      setOpen(false);
      document.querySelector<HTMLElement>(`[${FOLD_BUTTON_ATTR}]`)?.focus();
    };
    const onDown = (event: MouseEvent) => {
      if (!(event.target as Element).closest?.(`[${FOLD_LIST_ATTR}]`)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, setOpen]);

  // A row pick of the open list: the page changes, so the focus moves to the record pane once the
  // new page has drawn its heading. The page tells the frame its title (`AdminHeading`) in the same
  // commit that draws its record, so the title is the signal: no polling (HSA-451).
  const { title } = useFrameHeading();
  const awaiting = useRef(false);
  useEffect(() => {
    if (open) {
      openedOn.current = pathname;
      return;
    }
    const from = openedOn.current;
    openedOn.current = null;
    if (from !== null && from !== pathname) awaiting.current = true;
    if (!awaiting.current || title === null) return;
    // Next keeps the pane of the page before, hidden, with the same id: take the one in view.
    const record = Array.from(document.querySelectorAll<HTMLElement>("#record")).find((pane) => pane.offsetParent !== null);
    if (!record?.querySelector("h1")) return;
    awaiting.current = false;
    const active = document.activeElement;
    if (active === document.body || active === null || (active as Element).closest?.(`[${FOLD_LIST_ATTR}]`)) record.focus();
  }, [open, pathname, title]);

  if (!foldable) return undefined;
  return { wide, open, onToggle: () => setOpen(!open) };
}
