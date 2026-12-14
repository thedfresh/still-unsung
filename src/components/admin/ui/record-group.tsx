"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { GROUP_CHANGED } from "@/lib/data/wording/record-groups";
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

/** Which groups are open, by page and group: `/admin/people/12#names`. */
type Memory = Map<string, boolean>;
const MemoryContext = createContext<Memory | null>(null);

/**
 * The frame's memory of open groups. A save reads the record again and draws its editor anew;
 * without this, every group the admin had open would close. The admin frame's layout holds it, so
 * it lasts across saves and refreshes, and ends with the tab.
 */
export function OpenGroupsMemory({ children }: { children: ReactNode }) {
  const [memory] = useState<Memory>(() => new Map());
  return <MemoryContext.Provider value={memory}>{children}</MemoryContext.Provider>;
}

/** The record's draft as the page holds it: the record as read (`base`) and what the form shows (`work`). */
export interface GroupDraftValue {
  base: unknown;
  work: unknown;
}
const DraftContext = createContext<GroupDraftValue | null>(null);
/** Gives the groups the draft, so a closed group can say it holds unsaved changes. */
export const GroupDraft = DraftContext.Provider;

/** The value for `GroupDraft`, kept the same while the draft is the same. */
export function useGroupDraft(base: unknown, work: unknown): GroupDraftValue {
  return useMemo(() => ({ base, work }), [base, work]);
}

/** The value at a dotted path ("fields.title") inside a draft; undefined where the path ends early. */
function valueAt(value: unknown, path: string): unknown {
  let at = value;
  for (const part of path.split(".")) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string, unknown>)[part];
  }
  return at;
}

/** True when the draft's working copy differs from its base at one of the paths. */
export function draftChangedAt(draft: GroupDraftValue | null, paths: readonly string[]): boolean {
  if (!draft) return false;
  return paths.some((path) => JSON.stringify(valueAt(draft.base, path)) !== JSON.stringify(valueAt(draft.work, path)));
}

interface Props {
  /** The id of the group's heading button; the section is named by it. */
  id: string;
  title: string;
  /** One line that says what the group holds while it is closed: "Members: Robert Hunter … · 1977–1978". */
  summary: ReactNode;
  /**
   * The parts of the draft the group edits, as dotted paths: `members`, `fields.pageText`. While
   * one differs from the record as read, the closed group's summary ends with "· changed".
   */
  changes?: readonly string[];
  children: ReactNode;
}

/**
 * One group of a record page (HSA-517): a heading that starts closed, with a one-line summary of
 * what it holds. A click on the heading or the summary opens the group; several may be open. The
 * body stays mounted while closed, so a field keeps its state. Every record type, the show's own
 * facts and the lyric page use this one group.
 */
export function RecordGroup({ id, title, summary, changes = [], children }: Props) {
  const startOpen = useContext(StartOpenContext);
  const memory = useContext(MemoryContext);
  const changed = draftChangedAt(useContext(DraftContext), changes);
  // The group's key in the memory: the page's path and the group's id. The path is the router's,
  // not the window's: during a step to the next record, the window can still show the last one.
  const key = `${usePathname() ?? ""}#${id}`;
  // On the first load the memory is empty, so the server and the browser draw the same group.
  const recalled = () => memory?.get(key) ?? startOpen;
  const [state, setState] = useState(() => ({ key, open: recalled() }));
  // A step to another record can keep the group mounted: it then reads that record's memory.
  if (state.key !== key) setState({ key, open: recalled() });
  const open = state.key === key ? state.open : recalled();
  /** Open or close the group, and keep that in the memory. */
  const setOpen = useCallback(
    (next: boolean) => {
      memory?.set(key, next);
      setState({ key, open: next });
    },
    [memory, key],
  );
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const show = () => setOpen(true);
    element.addEventListener(OPEN_EVENT, show);
    return () => element.removeEventListener(OPEN_EVENT, show);
  }, [setOpen]);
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
            onClick={() => setOpen(!open)}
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
          // A restored draft shows where its edits are: "· changed" stays on screen when the summary is cut short.
          <p id={summaryId} className="flex min-w-0 flex-1 cursor-pointer gap-1 text-small text-muted" onClick={() => setOpen(true)}>
            <span className="min-w-0 truncate">{summary}</span>
            {/* The leading space keeps the words apart for a screen reader; the flex gap spaces them on screen. */}
            {changed ? <strong className="shrink-0 font-semibold text-ink">{` · ${GROUP_CHANGED}`}</strong> : null}
          </p>
        )}
      </div>
      <div id={bodyId} hidden={!open} className="flex min-w-0 flex-col gap-3 pb-4 pl-5">
        <LabelsLeft value>{children}</LabelsLeft>
      </div>
    </section>
  );
}
