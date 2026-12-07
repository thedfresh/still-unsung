"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

/** What a page tells the header: its title, and the public page of its record. */
export interface FrameHeading {
  title: string | null;
  publicHref: string | null;
}

const NONE: FrameHeading = { title: null, publicHref: null };
const HeadingContext = createContext<FrameHeading>(NONE);
const SetHeadingContext = createContext<(heading: FrameHeading) => void>(() => {});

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
