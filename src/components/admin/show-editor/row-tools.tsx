"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { DraftDoc } from "@/lib/shows/draft";
import { liveSets, relocate, removeRows, removeSet, rowKeys, setOfRow, summarizeRemoval, summarizeSet, type Destination, type RemovalSummary } from "@/lib/shows/draft-moves";
import { rowBefore } from "@/lib/shows/draft-rows";
import { useEditor } from "./editor-context";

/** A delete that waits for the user's yes, because records hang from the rows. */
export interface Asking extends RemovalSummary {
  keys: string[];
  /** The row (or "bar", or a set key) that shows the question. */
  anchor: string;
  /** The set to delete, when the question is about a whole set. */
  setKey: string | null;
}

/** The delete just made, until the next change of the draft. */
export interface UndoLine {
  text: string;
  run: () => void;
}

/** What the rows share: the ticked rows, the delete question, the undo line and a drag in progress. */
export interface RowTools {
  selected: ReadonlySet<string>;
  /** The one row whose details are open, or null. Opening a row closes any other. */
  open: string | null;
  openRow: (key: string | null) => void;
  /** Tick or untick a row. With `range`, tick every row from the last ticked one to this one. */
  toggle: (key: string, range: boolean) => void;
  clear: () => void;
  /** Delete rows at once, or ask first when records hang from them. */
  remove: (keys: string[], anchor: string) => void;
  /** Delete a set with its rows: at once when it is empty, else after the question. */
  removeSetAsk: (setKey: string) => void;
  asking: Asking | null;
  confirm: () => void;
  cancel: () => void;
  undo: UndoLine | null;
  /** True while a row is dragged. It reads a ref, so a drag over a row sees it at once. */
  dragging: () => boolean;
  startDrag: (key: string) => void;
  endDrag: () => void;
  /** Drop the dragged row, or all ticked rows when the dragged row is ticked. */
  dropTo: (to: Destination) => void;
}

const RowToolsContext = createContext<RowTools | null>(null);

export function useRowTools(): RowTools {
  const tools = useContext(RowToolsContext);
  if (!tools) throw new Error("useRowTools needs the setlist around it.");
  return tools;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function RowToolsProvider({ children }: { children: ReactNode }) {
  const { doc, update, focus } = useEditor();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<Asking | null>(null);
  const [undone, setUndone] = useState<{ before: DraftDoc; after: DraftDoc; text: string } | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  // The dragged row is a ref, not state: a render in the drag start event would cancel the drag.
  const drag = useRef<string | null>(null);
  const last = useRef<string | null>(null);

  // Only rows still in the list count as ticked.
  const live = useMemo(() => new Set(rowKeys(doc)), [doc]);
  const selected = useMemo(() => new Set([...ticked].filter((key) => live.has(key))), [ticked, live]);

  function perform(keys: string[]) {
    const summary = summarizeRemoval(doc, keys);
    const after = removeRows(doc, keys);
    if (after === doc) return;
    const first = keys.find((key) => live.has(key));
    const set = first ? setOfRow(doc, first) : undefined;
    if (first && set) focus.request(rowBefore(doc, set.key, first));
    setUndone({ before: doc, after, text: `Deleted ${plural(summary.rows, "row", "rows")}${summary.attached.length > 0 ? ` and ${summary.attached.join(", ")}` : ""}.` });
    setAsking(null);
    setTicked(new Set());
    update(() => after);
  }

  function performSet(setKey: string) {
    const summary = summarizeSet(doc, setKey);
    const number = liveSets(doc).findIndex((s) => s.key === setKey) + 1;
    const after = removeSet(doc, setKey);
    if (after === doc) return;
    const detail = summary.rows > 0 ? ` with ${plural(summary.rows, "row", "rows")}${summary.attached.length > 0 ? ` and ${summary.attached.join(", ")}` : ""}` : "";
    setUndone({ before: doc, after, text: `Deleted set ${number}${detail}.` });
    setAsking(null);
    setTicked(new Set());
    update(() => after);
  }

  const tools: RowTools = {
    selected,
    open: opened !== null && live.has(opened) ? opened : null,
    openRow: setOpened,
    removeSetAsk: (setKey) => {
      const summary = summarizeSet(doc, setKey);
      if (summary.rows === 0) performSet(setKey);
      else setAsking({ ...summary, keys: [], anchor: setKey, setKey });
    },
    toggle: (key, range) => {
      const order = rowKeys(doc);
      const from = last.current === null ? -1 : order.indexOf(last.current);
      const to = order.indexOf(key);
      setTicked((now) => {
        const next = new Set([...now].filter((k) => live.has(k)));
        if (range && from >= 0 && to >= 0) order.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((k) => next.add(k));
        else if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      last.current = key;
    },
    clear: () => setTicked(new Set()),
    remove: (keys, anchor) => {
      const summary = summarizeRemoval(doc, keys);
      if (summary.rows === 0) return;
      if (summary.attached.length > 0) setAsking({ ...summary, keys, anchor, setKey: null });
      else perform(keys);
    },
    asking,
    confirm: () => asking && (asking.setKey === null ? perform(asking.keys) : performSet(asking.setKey)),
    cancel: () => setAsking(null),
    undo: undone && undone.after === doc ? { text: undone.text, run: () => update(() => undone.before) } : null,
    dragging: () => drag.current !== null,
    startDrag: (key) => {
      drag.current = key;
    },
    endDrag: () => {
      drag.current = null;
    },
    dropTo: (to) => {
      const dragged = drag.current;
      if (dragged === null) return;
      const keys = selected.has(dragged) ? [...selected] : [dragged];
      drag.current = null;
      update((d) => relocate(d, keys, to));
    },
  };
  return <RowToolsContext.Provider value={tools}>{children}</RowToolsContext.Provider>;
}
