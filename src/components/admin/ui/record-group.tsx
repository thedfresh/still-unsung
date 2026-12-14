"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { LabelsLeft } from "./compact";

/** The event that opens the group holding an element: `revealInGroup` sends it. */
const OPEN_EVENT = "record-group-open";

/**
 * Open the group that holds an element, so a jump to it (the cite form of the whole record, a
 * problem) finds it on screen. An element outside a group is left as it is.
 */
export function revealInGroup(element: Element | null) {
  element?.closest("[data-record-group]")?.dispatchEvent(new Event(OPEN_EVENT));
}

/** True: the groups start open. A new record has no summary to read yet, so its groups start open. */
const StartOpenContext = createContext(false);
export const GroupsStartOpen = StartOpenContext.Provider;

interface Props {
  /** The id of the group's heading button; the section is named by it. */
  id: string;
  title: string;
  /** One line that says what the group holds while it is closed: "Members: Robert Hunter … · 1977–1978". */
  summary: ReactNode;
  children: ReactNode;
}

/**
 * One group of a record page (HSA-517): a heading that starts closed, with a one-line summary of
 * what it holds. A click on the heading or the summary opens the group; several may be open. The
 * body stays mounted while closed, so a field keeps its state. Every record type, the show's own
 * facts and the lyric page use this one group.
 */
export function RecordGroup({ id, title, summary, children }: Props) {
  const startOpen = useContext(StartOpenContext);
  const [open, setOpen] = useState(startOpen);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const show = () => setOpen(true);
    element.addEventListener(OPEN_EVENT, show);
    return () => element.removeEventListener(OPEN_EVENT, show);
  }, []);
  const bodyId = `${id}-body`;
  const summaryId = `${id}-summary`;
  return (
    <section ref={box} data-record-group data-section={id} aria-labelledby={id} className="flex min-w-0 scroll-mt-32 flex-col border-t border-line first:border-t-0">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2 className="m-0">
          <button
            type="button"
            id={id}
            aria-expanded={open}
            aria-controls={bodyId}
            aria-describedby={open ? undefined : summaryId}
            onClick={() => setOpen((now) => !now)}
            className="inline-flex min-h-11 items-center gap-2 text-left text-lg font-semibold text-ink hover:underline"
          >
            <span aria-hidden="true" className="inline-block w-3 text-muted">
              {open ? "▾" : "▸"}
            </span>
            {title}
          </button>
        </h2>
        {open ? null : (
          // The summary is part of the heading's target for a pointer; the keyboard uses the button.
          <p id={summaryId} className="min-w-0 flex-1 cursor-pointer truncate text-small text-muted" onClick={() => setOpen(true)}>
            {summary}
          </p>
        )}
      </div>
      <div id={bodyId} hidden={!open} className="flex min-w-0 flex-col gap-3 pb-4 pl-5">
        <LabelsLeft value>{children}</LabelsLeft>
      </div>
    </section>
  );
}
