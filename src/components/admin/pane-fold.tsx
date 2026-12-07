"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The layer of a list that lies over the record (HSA-439). It is above the show editor's top bar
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
 * the record pane. The list stays mounted, so its search, page and scroll hold. A new page folds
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
  // new page has drawn its heading (the pane is drawn again when the page replaces its "Loading…").
  useEffect(() => {
    if (open) {
      openedOn.current = pathname;
      return;
    }
    const from = openedOn.current;
    openedOn.current = null;
    if (from === null || from === pathname) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      // Next keeps the pane of the page before, hidden, with the same id: take the one in view.
      const record = Array.from(document.querySelectorAll<HTMLElement>("#record")).find((pane) => pane.offsetParent !== null);
      if (record?.querySelector("h1")) {
        const active = document.activeElement;
        if (active === document.body || active === null || (active as Element).closest?.(`[${FOLD_LIST_ATTR}]`)) record.focus();
        clearInterval(timer);
      } else if (tries >= 30) clearInterval(timer);
    }, 100);
    return () => clearInterval(timer);
  }, [open, pathname]);

  if (!foldable) return undefined;
  return { wide, open, onToggle: () => setOpen(!open) };
}
