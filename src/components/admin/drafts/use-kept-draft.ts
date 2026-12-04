"use client";

import { useCallback, useEffect, useRef } from "react";
import { discardDraftAction, saveDraftAction } from "@/app/admin/draft-action";
import type { DraftRef } from "@/lib/validation/drafts";

/** How long the editor waits after the last edit before it keeps the draft, in milliseconds. */
const KEEP_DELAY = 400;

export interface KeptDraft {
  /** Keep the latest state now, before a save, so the save's clear comes after it. */
  flush: () => void;
  /** Clear the kept draft now. */
  discard: () => void;
}

/**
 * The one hook that keeps an editor's draft on the server (architecture 3.8). Every editor calls
 * it with its state: the hook keeps the state a moment after each edit, and clears the kept
 * draft when the state holds no change. The page reads the kept draft (`loadDraft`) and hands it
 * to the editor, so a draft started on one device opens on another. A good save clears it on
 * the server. Server Actions run one at a time, so a flush before a save is kept before the save
 * clears it.
 */
export function useKeptDraft(ref: DraftRef, body: unknown, empty: boolean, kept: unknown): KeptDraft {
  // What the server holds now, as JSON; null when it holds no draft.
  const held = useRef<string | null>(kept === null || kept === undefined ? null : JSON.stringify(kept));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const next = useRef<() => void>(() => {});
  const { kind, key } = ref;

  const write = useCallback(
    (text: string | null, value: unknown) => {
      if (text === held.current) return;
      held.current = text;
      if (text === null) void discardDraftAction({ ref: { kind, key } });
      else void saveDraftAction({ ref: { kind, key }, body: value });
    },
    [kind, key],
  );

  useEffect(() => {
    const text = empty ? null : JSON.stringify(body);
    next.current = () => write(text, body);
    if (text === held.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      next.current();
    }, KEEP_DELAY);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [body, empty, write]);

  return {
    flush: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      next.current();
    },
    discard: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      write(null, null);
    },
  };
}
