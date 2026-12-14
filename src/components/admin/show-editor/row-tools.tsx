"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { ROW_KEY } from "@/lib/drafts/joined";
import type { DraftDoc } from "@/lib/shows/draft";
import { joinWithAbove, liveSets, relocate, removeRows, removeSet, restoreRows, rowKeys, summarizeSet, type Destination, type RemovalSummary } from "@/lib/shows/draft-moves";
import { parseId } from "@/lib/ids";
import type { PanelGroup } from "@/lib/shows/setlist-row";
import { openingPanelRow } from "@/lib/shows/segment-panel";
import { useEditor } from "./editor-context";

/** A set delete that waits for the user's yes, because rows are in the set. */
export interface Asking extends RemovalSummary {
  /** The set to delete. */
  setKey: string;
}

/** The set delete just made, until the next change of the draft. */
export interface UndoLine {
  text: string;
  run: () => void;
}

/** The id of the Undo button on a deleted row's strip, by the key of the strip's first row. */
export const stripUndoId = (key: string) => `undo-${key}`;

/** What the rows share: the ticked rows, the set delete question, the undo line and a drag in progress. */
export interface RowTools {
  selected: ReadonlySet<string>;
  /** The one row the segment panel shows (HSA-503), or null. Opening a row closes any other. */
  open: string | null;
  /** Open a row in the segment panel; with `group`, open that group of the panel too (a click on a tag). */
  openRow: (key: string | null, group?: PanelGroup) => void;
  /** The panel group a tag asked for, until the panel has opened it. */
  wantedGroup: PanelGroup | null;
  takeGroup: () => void;
  /** The work of the song's performances the show was opened from (`?work=`), or null: the panel steps through its rows. */
  fromWork: number | null;
  /** Tick or untick a row. With `range`, tick every row from the last ticked one to this one. */
  toggle: (key: string, range: boolean) => void;
  clear: () => void;
  /** Delete rows at once (HSA-356). Each deleted row's line becomes a strip with Undo. */
  remove: (keys: string[]) => void;
  /** Whether two deleted rows went in the same delete, so they share one strip. */
  together: (a: string, b: string) => boolean;
  /** Bring back the rows of a strip. */
  restore: (keys: string[]) => void;
  /** Delete a set with its rows: at once when it is empty, else after the question. */
  removeSetAsk: (setKey: string) => void;
  asking: Asking | null;
  confirm: () => void;
  /** Join the asked set with the set above instead of deleting it. */
  joinInstead: () => void;
  cancel: () => void;
  undo: UndoLine | null;
  /**
   * One step on the ticked rows (HSA-359): join, split, move together, lineup, cite. The whole
   * step is one change of the draft, and the undo line takes all of it back.
   */
  bulk: (text: string, change: (doc: DraftDoc) => DraftDoc) => void;
  /** The drag in progress (HSA-528): the dragged row, how far it moved, and where it would drop. */
  drag: SetlistDrag | null;
  setDrag: (drag: SetlistDrag | null) => void;
  /** Drop the dragged row, or all ticked rows when the dragged row is ticked. */
  dropTo: (dragged: string, to: Destination) => void;
}

/** A setlist drag: the dragged row's key, how far it moved, and the row it drops before or after (no row: the end of an empty set). */
export interface SetlistDrag {
  key: string;
  dy: number;
  over: { key: string | null; setKey: string; side: "before" | "after" } | null;
}

const RowToolsContext = createContext<RowTools | null>(null);

export function useRowTools(): RowTools {
  const tools = useContext(RowToolsContext);
  if (!tools) throw new Error("useRowTools needs the setlist around it.");
  return tools;
}

/** A count with its noun: "1 row", "3 rows". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A row opened from a song's page (HSA-535): the row, and the song whose rows the panel steps through. */
export interface SongRow {
  row: string;
  work: number;
}

export function RowToolsProvider({ song, children }: { song?: SongRow; children: ReactNode }) {
  const { doc, update, setTypes, focus } = useEditor();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<Asking | null>(null);
  const [undone, setUndone] = useState<{ before: DraftDoc; after: DraftDoc; text: string } | null>(null);
  // HSA-373: `?row=<key>` opens that row, as the lyric page's bar goes back to it. HSA-503: a show
  // opened from a song's performances (`?work=<id>`) opens the first row of that work, or its last
  // with `?row=last` ("Previous performance"). HSA-535: on a song's page, the song names the row.
  const query = useSearchParams();
  const fromWork = song ? song.work : parseId(query.get("work"));
  const [opened, setOpened] = useState<string | null>(() => {
    if (song) return song.row;
    const row = query.get("row");
    return row !== null && ROW_KEY.test(row) ? row : openingPanelRow(doc, fromWork, row);
  });
  // Another performance of the same show: the song's page names another row.
  const [named, setNamed] = useState(song?.row);
  if (song && song.row !== named) {
    setNamed(song.row);
    setOpened(song.row);
  }
  const [wantedGroup, setWantedGroup] = useState<PanelGroup | null>(null);
  // Which delete each deleted row went in: rows of one delete that sit together share a strip.
  const [batches, setBatches] = useState<ReadonlyMap<string, number>>(new Map());
  const batch = useRef(0);
  const [drag, setDrag] = useState<SetlistDrag | null>(null);
  const last = useRef<string | null>(null);

  // Only rows still in the list count as ticked.
  const live = useMemo(() => new Set(rowKeys(doc)), [doc]);
  const selected = useMemo(() => new Set([...ticked].filter((key) => live.has(key))), [ticked, live]);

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
    openRow: (key, group) => {
      setOpened(key);
      setWantedGroup(group ?? null);
    },
    wantedGroup,
    takeGroup: () => setWantedGroup(null),
    fromWork,
    removeSetAsk: (setKey) => {
      const summary = summarizeSet(doc, setKey);
      if (summary.rows === 0) performSet(setKey);
      else setAsking({ ...summary, setKey });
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
    remove: (keys) => {
      const gone = keys.filter((key) => live.has(key));
      const after = removeRows(doc, gone);
      if (after === doc) return;
      batch.current += 1;
      const id = batch.current;
      setBatches((now) => new Map([...now, ...gone.map((key): [string, number] => [key, id])]));
      setTicked(new Set());
      update(() => after);
      // The focus goes to the Undo of the first strip: the delete button it was on has gone.
      const first = rowKeys(doc).find((key) => gone.includes(key));
      if (first) requestAnimationFrame(() => document.getElementById(stripUndoId(first))?.focus());
    },
    together: (a, b) => batches.has(a) && batches.get(a) === batches.get(b),
    restore: (keys) => {
      update((d) => restoreRows(d, keys));
      // The strip and its Undo button go: the focus goes to the first row that came back.
      if (keys[0]) focus.request(keys[0]);
    },
    asking,
    confirm: () => asking && performSet(asking.setKey),
    joinInstead: () => {
      if (!asking) return;
      const setKey = asking.setKey;
      setAsking(null);
      update((d) => joinWithAbove(d, setKey, setTypes));
    },
    cancel: () => setAsking(null),
    undo: undone && undone.after === doc ? { text: undone.text, run: () => update(() => undone.before) } : null,
    bulk: (text, change) => {
      const after = change(doc);
      if (after === doc) return;
      setUndone({ before: doc, after, text });
      update(() => after);
    },
    drag,
    setDrag,
    dropTo: (dragged, to) => {
      const keys = selected.has(dragged) ? [...selected] : [dragged];
      setDrag(null);
      update((d) => relocate(d, keys, to));
    },
  };
  return <RowToolsContext.Provider value={tools}>{children}</RowToolsContext.Provider>;
}
