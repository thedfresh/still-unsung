"use client";

import { useEffect, type RefObject } from "react";

/**
 * While `open`, a click or a focus outside `wrap` calls `setOpen(false)`: a menu or a popover
 * closes when the user moves away from it. `setOpen` is the state setter, so it never changes.
 */
export function useCloseOutside(wrap: RefObject<HTMLElement | null>, open: boolean, setOpen: (open: boolean) => void): void {
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("focusin", away);
    };
  }, [wrap, open, setOpen]);
}
