"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** What a page tells the header: its title, and the public page of its record. */
export interface FrameHeading {
  title: string | null;
  publicHref: string | null;
}

const NONE: FrameHeading = { title: null, publicHref: null };
const HeadingContext = createContext<FrameHeading>(NONE);
const SetHeadingContext = createContext<(heading: FrameHeading) => void>(() => {});
/** The place in the header line where a page puts its own controls (HSA-451). */
const SlotContext = createContext<HTMLElement | null>(null);
const SetSlotContext = createContext<(slot: HTMLElement | null) => void>(() => {});

/** Wraps the frame. The header reads the heading; the page sets it with `AdminHeading`. */
export function AdminFrameProvider({ children }: { children: ReactNode }) {
  const [heading, setHeading] = useState<FrameHeading>(NONE);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <SetHeadingContext.Provider value={setHeading}>
      <SetSlotContext.Provider value={setSlot}>
        <SlotContext.Provider value={slot}>
          <HeadingContext.Provider value={heading}>{children}</HeadingContext.Provider>
        </SlotContext.Provider>
      </SetSlotContext.Provider>
    </SetHeadingContext.Provider>
  );
}

export function useFrameHeading(): FrameHeading {
  return useContext(HeadingContext);
}

/** The header draws the slot element with this ref; a page's `AdminHeaderControls` appear in it. */
export function useHeaderSlotRef(): (slot: HTMLElement | null) => void {
  return useContext(SetSlotContext);
}

/** A page renders this to put controls in the header line (for example the previous and next links). They leave with the page. */
export function AdminHeaderControls({ children }: { children: ReactNode }) {
  const slot = useContext(SlotContext);
  return slot ? createPortal(children, slot) : null;
}

/** A page renders this to fill the header line. It draws nothing and clears the line when the page leaves. */
export function AdminHeading({ title, publicHref }: { title: string; publicHref?: string }) {
  const set = useContext(SetHeadingContext);
  const next = useMemo(() => ({ title, publicHref: publicHref ?? null }), [title, publicHref]);
  useLayoutEffect(() => {
    set(next);
    return () => set(NONE);
  }, [set, next]);
  return null;
}
