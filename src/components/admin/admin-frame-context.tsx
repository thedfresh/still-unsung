"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * What a page tells the header: its title. A record page draws its own record header in the page
 * (HSA-516): its previous and next links, "Back to <list>" and the public page are not in the
 * frame's header line, so nothing depends on the frame and the page hydrating in one order.
 */
export interface FrameHeading {
  title: string | null;
}

const NONE: FrameHeading = { title: null };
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
export function AdminHeading({ title }: { title: string }) {
  const set = useContext(SetHeadingContext);
  useLayoutEffect(() => {
    set({ title });
    return () => set(NONE);
  }, [set, title]);
  return null;
}
