"use client";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { escapeCloses } from "@/components/admin/ui/escape-closes";
import { BUTTON_CLASS, PANEL_GROUND_CLASS } from "@/components/admin/ui/styles";

/**
 * Citing takes over the right panel (HSA-539). The panel's cards stay mounted but hidden while the
 * cite form shows in their place, so "Back" finds them as they were. One form at a time: a form
 * that opens closes the one before it.
 */
interface Citing {
  /** The form that holds the panel, or null while the cards show. */
  owner: string | null;
  take: (owner: string) => void;
  drop: (owner: string) => void;
  /** The element the form is drawn into. */
  slot: HTMLElement | null;
  setSlot: (slot: HTMLElement | null) => void;
  /** The record the panel shows, in words: "show", "song", "person". */
  noun: string;
}

const CitingContext = createContext<Citing | null>(null);

/**
 * Holds the cite form's place for one record screen. The list card and the panel share it, so a
 * form opened from the list (a setlist row's ⋯) takes the panel too. An inner provider defers to
 * an outer one.
 */
export function CitingProvider({ noun, children }: { noun: string; children: ReactNode }) {
  const outer = useContext(CitingContext);
  const [owner, setOwner] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const take = useCallback((next: string) => setOwner(next), []);
  const drop = useCallback((gone: string) => setOwner((current) => (current === gone ? null : current)), []);
  const value = useMemo(() => ({ owner, take, drop, slot, setSlot, noun }), [owner, take, drop, slot, noun]);
  if (outer) return <>{children}</>;
  return <CitingContext.Provider value={value}>{children}</CitingContext.Provider>;
}

/** True while a cite form holds the panel. */
export function useCitingOpen(): boolean {
  return !!useContext(CitingContext)?.owner;
}

/** The noun of the record the cite form returns to: "show". Off a record screen, "record". */
export function useCitingNoun(): string {
  return useContext(CitingContext)?.noun ?? "record";
}

/**
 * The panel's own content, hidden while a cite form holds the panel, and the place the form is
 * drawn. Both wrappers take no box of their own (`contents`), so the panel's layout is the same.
 */
export function CitingSwap({ children }: { children: ReactNode }) {
  const citing = useContext(CitingContext);
  return (
    <>
      <div data-citing-hides="" hidden={!!citing?.owner} className="contents">
        {children}
      </div>
      <div ref={citing?.setSlot} data-citing-slot="" className="contents" />
    </>
  );
}

/** An area that the cite form takes over, with its own place: the lyric page's version, the design page. */
export function CitingArea({ noun, children }: { noun: string; children: ReactNode }) {
  return (
    <CitingProvider noun={noun}>
      <CitingSwap>{children}</CitingSwap>
    </CitingProvider>
  );
}

/** Move the focus once the panel's cards show again: a frame later, after they lose `hidden`. */
export function focusSoon(target: { current: HTMLElement | null }) {
  requestAnimationFrame(() => target.current?.focus());
}

interface Props {
  /** The small line above the title: "Cite a fact". */
  kicker: string;
  /** The fact or the records cited: "The date of the show". */
  title: string;
  /** "‹ Back" and Escape: back to the cards, with no change. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * The cite form in the right panel (HSA-539): a header with what is cited and "‹ Back to the …",
 * then the form's cards on the panel ground. It is drawn into the panel's place while it is
 * mounted; the panel's cards come back when it goes. Opening moves the focus to its heading.
 */
export function CitePanel({ kicker, title, onClose, children }: Props) {
  const citing = useContext(CitingContext);
  const id = useId();
  const headingId = `${id}-heading`;
  const heading = useRef<HTMLHeadingElement>(null);
  const take = citing?.take;
  const drop = citing?.drop;
  useLayoutEffect(() => {
    take?.(id);
    return () => drop?.(id);
  }, [take, drop, id]);
  // Another form took the panel: this one closes.
  const held = useRef(false);
  const owner = citing?.owner ?? null;
  useEffect(() => {
    if (owner === id) held.current = true;
    else if (held.current) {
      held.current = false;
      onClose();
    }
  }, [owner, id, onClose]);
  // A frame later: a click's own default action must finish first, or the browser takes the focus back.
  useEffect(() => {
    const frame = requestAnimationFrame(() => heading.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  const onKey = escapeCloses(onClose);
  const noun = citing?.noun ?? "record";
  const form = (
    <section aria-labelledby={headingId} data-cite-panel="" onKeyDown={onKey} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-hairline px-5 pb-3 pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-small font-semibold text-source">{kicker}</p>
          <h2 ref={heading} id={headingId} tabIndex={-1} className="break-words text-2xl font-bold text-ink focus:outline-none">
            {title}
          </h2>
        </div>
        <button type="button" className={BUTTON_CLASS.secondary} onClick={onClose}>
          <span aria-hidden="true">‹</span> Back to the {noun}
        </button>
      </div>
      <div className={`@container flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 split:overflow-y-auto ${PANEL_GROUND_CLASS}`}>{children}</div>
    </section>
  );
  // Off a record screen the form stays in the flow, where it was opened.
  if (!citing) return form;
  if (citing.owner !== id || !citing.slot) return null;
  return createPortal(form, citing.slot);
}
