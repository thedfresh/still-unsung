"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** What a page tells the header: its title, and the public page of its record. */
export interface FrameHeading {
  title: string | null;
  publicHref: string | null;
}

const NONE: FrameHeading = { title: null, publicHref: null };
const HeadingContext = createContext<FrameHeading>(NONE);
const SetHeadingContext = createContext<(heading: FrameHeading) => void>(() => {});
/**
 * The place in the header line where a page puts its own controls (HSA-451). It is a fixed element,
 * not state of the provider: a state update while the frame's streamed parts still hydrate made
 * React render them again on the client and leave the server copy hidden in the page.
 */
export const HEADER_SLOT_ID = "admin-header-slot";

/** Wraps the frame. The header reads the heading; the page sets it with `AdminHeading`. */
export function AdminFrameProvider({ children }: { children: ReactNode }) {
  const [heading, setHeading] = useState<FrameHeading>(NONE);
  return (
    <SetHeadingContext.Provider value={setHeading}>
      <HeadingContext.Provider value={heading}>{children}</HeadingContext.Provider>
    </SetHeadingContext.Provider>
  );
}

export function useFrameHeading(): FrameHeading {
  return useContext(HeadingContext);
}

const subscribeNever = () => () => {};
const findSlot = () => document.getElementById(HEADER_SLOT_ID);
const noSlot = () => null;

/** A page renders this to put controls in the header line (for example the previous and next links). They leave with the page. */
export function AdminHeaderControls({ children }: { children: ReactNode }) {
  // The header's slot element is read on the client only, so the frame's provider never changes state for it.
  const slot = useSyncExternalStore(subscribeNever, findSlot, noSlot);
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
