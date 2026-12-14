"use client";

import { useEffect, useRef, useState } from "react";
import { showHistoryAction } from "@/app/admin/(frame)/shows/history-action";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";
import { AUTHOR_FILTERS, type AuthorFilter } from "@/lib/changes/authors";
import { AUTHOR_FILTER_LABELS } from "@/lib/data/wording/authors";
import type { HistoryEntry } from "@/lib/data/shows/edit-history";
import { HistoryItem } from "./history-item";

/** The record the History tab is filtered to: its `entities` ID and its name in words ("set 2"). */
export interface HistoryRecord {
  id: number;
  name: string;
}

interface Props {
  showId: number;
  /** The record the list is filtered to, or null for the whole show. */
  record: HistoryRecord | null;
  onClearRecord: () => void;
  /** Changes when the page reads the stored show again (after a save), so the list reads again too. */
  stamp: unknown;
  /** True while the draft has unsaved changes. */
  unsaved: boolean;
  /** Called once an undo is saved: the editor reads the stored show again. */
  onUndone: () => void;
}

interface Loaded {
  /** The filters the list was read with. */
  key: string;
  entries: HistoryEntry[];
  total: number;
  error: string | null;
}

/**
 * The History tab of the panel beside the show (HSA-357): every saved change to the show and its
 * records, newest first, 20 at a time. Filters: who made the change, and the one record a
 * "Changes to this …" link opened it for. Each change can be undone here; the list then reads
 * again, with the undo as its newest change.
 */
export function HistoryPanel({ showId, record, onClearRecord, stamp, unsaved, onUndone }: Props) {
  const [who, setWho] = useState<AuthorFilter>("all");
  const [reads, setReads] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [more, setMore] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const recordId = record?.id ?? null;
  const key = JSON.stringify([who, recordId]);
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  });
  useEffect(() => {
    let live = true;
    void showHistoryAction({ showId, who, recordId, offset: 0 }).then((result) => {
      if (!live) return;
      setLoaded(result.ok ? { key, ...result.data, error: null } : { key, entries: [], total: 0, error: result.error.message });
    });
    return () => {
      live = false;
    };
  }, [showId, who, recordId, key, stamp, reads]);

  const showMore = async () => {
    if (!loaded) return;
    const asked = key;
    setMore(true);
    const result = await showHistoryAction({ showId, who, recordId, offset: loaded.entries.length });
    setMore(false);
    // Ignore an answer to filters that changed meanwhile.
    if (asked !== keyNow.current) return;
    setLoaded((now) => {
      if (!now || now.key !== asked) return now;
      if (!result.ok) return { ...now, error: result.error.message };
      const listed = new Set(now.entries.map((entry) => entry.changesetId));
      return { ...now, entries: [...now.entries, ...result.data.entries.filter((entry) => !listed.has(entry.changesetId))], total: result.data.total };
    });
  };
  const current = loaded?.key === key ? loaded : null;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">History</h2>
      <label className={FIELD_CLASS}>
        Made by
        <select value={who} onChange={(e) => setWho(e.target.value as AuthorFilter)} className={INPUT_CLASS}>
          {AUTHOR_FILTERS.map((filter) => (
            <option key={filter} value={filter}>
              {AUTHOR_FILTER_LABELS[filter]}
            </option>
          ))}
        </select>
      </label>
      {record ? (
        <p className="flex flex-wrap items-center gap-2">
          <span>Only changes to {record.name}.</span>
          <button type="button" className="text-small font-semibold text-ink underline underline-offset-2 hover:decoration-2" onClick={onClearRecord}>
            Show every change to the show
          </button>
        </p>
      ) : null}
      {said ? <Message tone="success">{said}</Message> : null}
      <p role="status" className={HINT_CLASS}>
        {current === null ? "Loading the changes…" : current.total === 0 ? "No saved changes." : `Showing ${current.entries.length} of ${current.total} ${current.total === 1 ? "change" : "changes"}, newest first.`}
      </p>
      {current?.error ? <Message tone="error">{current.error}</Message> : null}
      {current && current.entries.length > 0 ? (
        <ol aria-label={record ? `Changes to ${record.name}` : "Changes to the show"} className="flex flex-col gap-2">
          {current.entries.map((entry) => (
            <HistoryItem
              key={entry.changesetId}
              entry={entry}
              unsaved={unsaved}
              onUndone={(undoId, changesetId) => {
                setSaid(`Change ${changesetId} is undone. The undo is change ${undoId}.`);
                setReads((n) => n + 1);
                onUndone();
              }}
            />
          ))}
        </ol>
      ) : null}
      {current && current.entries.length < current.total ? (
        <button type="button" disabled={more} className={`${BUTTON_CLASS.secondary} self-start`} onClick={showMore}>
          Show more
        </button>
      ) : null}
    </div>
  );
}
