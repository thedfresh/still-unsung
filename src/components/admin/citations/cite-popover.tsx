"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { KeptEntries } from "./citation-fields";
import { BOX_TOP_CLASS, CloseButton } from "@/components/admin/ui/close-button";
import { CiteForm, type CiteProps } from "./cite-form";

/** Room the popover keeps from the window's edge, in px. */
const MARGIN = 8;
/** Under this much room below the anchor, and more above it, the popover opens upward. */
const ROOM = 320;

/** Where the popover sits for an anchor: under it, or above it when the window is short below. */
function placeBy(anchor: HTMLElement | null): CSSProperties {
  const rect = anchor?.getBoundingClientRect();
  if (!rect) return { top: MARGIN, left: MARGIN };
  const width = Math.min(544, window.innerWidth - 2 * MARGIN);
  const left = Math.max(MARGIN, Math.min(rect.left, window.innerWidth - width - MARGIN));
  const below = window.innerHeight - rect.bottom - MARGIN;
  const above = rect.top - MARGIN;
  if (below < ROOM && above > below) return { left, width, bottom: window.innerHeight - rect.top + 4, maxHeight: above - 4 };
  return { left, width, top: rect.bottom + 4, maxHeight: Math.max(below - 4, 160) };
}

/**
 * "Cite the whole …" from a ⋯ menu (HSA-501): the cite form of a whole record in the one popover,
 * under the place its owner draws this. It opens on the whole record, with the record's other
 * facts to choose from. The form's unsaved entries stay while the popover is open.
 */
export function WholeCitePopover({ title, onClose, ...props }: CiteProps & { title: string; onClose: () => void }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [kept, setKept] = useState<KeptEntries | null>(null);
  return (
    <>
      <span ref={anchor} className="block h-0 w-full basis-full" />
      <CitePopover title={title} anchor={anchor} onClose={onClose}>
        <CiteForm {...props} kept={kept} onKeep={setKept} />
      </CitePopover>
    </>
  );
}

/**
 * The one popover of the cite form (HSA-501), by the fact it cites. It is not modal: the page
 * stays in use behind it. It sits under its `anchor` (above it in a short window), moves focus in
 * when it opens, and closes on Escape or its Close button; `onClose` then puts the focus back on
 * the opener. It replaces the cite modal and the form that opened in the flow of a row.
 */
export function CitePopover({ title, anchor, onClose, children }: { title: string; anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  // The layout effect below places it before the first paint; it must not be hidden, or focus cannot enter it.
  const [style, setStyle] = useState<CSSProperties>({ top: MARGIN, left: MARGIN });

  useLayoutEffect(() => {
    const place = () => setStyle(placeBy(anchor.current));
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);
  // Focus moves in once: the form's own first field is not forced, so a picker stays closed.
  // A frame later: a click's own default action must finish first, or the browser takes the focus back.
  useEffect(() => {
    const frame = requestAnimationFrame(() => panel.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return createPortal(
    <div ref={panel} role="dialog" aria-label={title} tabIndex={-1} onKeyDown={onKey} style={style} className={`${BOX_TOP_CLASS} fixed z-40 flex flex-col gap-3 overflow-y-auto rounded-card border-2 border-ink bg-editing p-3 text-base font-normal text-ink shadow-raised focus-visible:outline-2 focus-visible:outline-ink`}>
      <CloseButton title={title} onClose={onClose} />
      {children}
    </div>,
    document.body,
  );
}
