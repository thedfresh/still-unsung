"use client";

import { useEffect, useId, useLayoutEffect, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";

const PANEL = "absolute top-full z-30 mt-1 w-full rounded-card border border-tan bg-cream p-3 shadow-soft sm:w-96";
const SHEET = "fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto overscroll-contain rounded-t-card border-t border-tan bg-cream p-4 pt-2 shadow-soft";

/** Below Tailwind's `sm` breakpoint a pill's panel is a bottom sheet (HSA-598). */
const PHONE = "(width < 40rem)";
const phoneQuery = () => (typeof window.matchMedia === "function" ? window.matchMedia(PHONE) : null);
function onPhoneChange(onChange: () => void) {
  const query = phoneQuery();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** True on a screen narrower than `sm`. The server renders no panel, so it says false. */
function usePhone(): boolean {
  return useSyncExternalStore(onPhoneChange, () => phoneQuery()?.matches ?? false, () => false);
}

/** What a row of filter pills needs to open one panel at a time (`usePanels`). */
export interface Panels<K extends string> {
  /** The open panel, or null. */
  open: K | null;
  /** True on a phone: the panel is a bottom sheet. */
  phone: boolean;
  /** The ID of the open panel, for the panel's own element. */
  panelId: string;
  /** The props of the pill that opens the panel `key`. */
  opener: (key: K) => { onClick: () => void; "aria-expanded": boolean; "aria-controls": string | undefined; "data-pill": K };
  /** Close the open panel. With `refocus`, the focus goes back to its pill. */
  close: (refocus: boolean) => void;
}

/** The pill of the row that opens the panel `key`: the element with that `data-pill`. */
function pillOf(root: HTMLElement | null, key: string | null): HTMLElement | null {
  return [...(root?.querySelectorAll<HTMLElement>("[data-pill]") ?? [])].find((pill) => pill.dataset.pill === key) ?? null;
}

/**
 * The panels of a row of filter pills (HSA-593), shared by the show list's pill row and the
 * instant lists: one panel is open at a time. It closes on Escape, on a click outside the row, or
 * when its pill is clicked again. It opens under its pill where it fits, else moved left to stay
 * inside the row, and its first control takes the focus. On a phone (HSA-598) it is a bottom sheet
 * over the dimmed page: the page behind does not scroll, and a tap on the dimmed page closes it.
 * The caller holds the row (`root`), gives each pill its `opener` props, and draws the open panel
 * in a `PanelBox` inside the row.
 */
export function usePanels<K extends string>(root: RefObject<HTMLElement | null>): Panels<K> {
  const [open, setOpen] = useState<K | null>(null);
  const panelId = `${useId()}-panel`;
  const phone = usePhone();

  useLayoutEffect(() => {
    const row = root.current;
    const panel = row?.querySelector<HTMLElement>("[data-panel-box]");
    const pill = pillOf(row, open);
    if (!row || !panel || !pill) return;
    const left = pill.getBoundingClientRect().left - row.getBoundingClientRect().left;
    panel.style.left = phone ? "" : `${Math.max(0, Math.min(left, row.clientWidth - panel.offsetWidth))}px`;
    panel.querySelector<HTMLElement>("input, button")?.focus();
  }, [root, open, phone]);

  // The page behind an open sheet does not scroll.
  useEffect(() => {
    if (!open || !phone) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = before);
  }, [open, phone]);

  // Escape and a click outside the row close the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(null);
      pillOf(root.current, open)?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [root, open]);

  return {
    open,
    phone,
    panelId,
    opener: (key) => ({ onClick: () => setOpen(open === key ? null : key), "aria-expanded": open === key, "aria-controls": open === key ? panelId : undefined, "data-pill": key }),
    close: (refocus) => {
      const pill = refocus ? pillOf(root.current, open) : null;
      setOpen(null);
      pill?.focus();
    },
  };
}

/** The box of the open panel, and on a phone the dimmed page behind it: a tap there closes the panel. */
export function PanelBox({ phone, onShade, children }: { phone: boolean; onShade: () => void; children: ReactNode }) {
  return (
    <>
      {phone && <div aria-hidden="true" data-sheet-shade onClick={onShade} className="fixed inset-0 z-40 bg-ink/30" />}
      <div data-panel-box className={phone ? SHEET : PANEL}>
        {children}
      </div>
    </>
  );
}
