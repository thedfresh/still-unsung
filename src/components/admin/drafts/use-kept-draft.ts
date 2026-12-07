"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { discardDraftAction, saveDraftAction } from "@/app/admin/draft-action";
import type { DraftRef } from "@/lib/validation/drafts";

/** How long the editor waits after the last edit before it keeps the draft, in milliseconds. */
const KEEP_DELAY = 400;

/** What the editor says when the server could not keep the draft. */
export const DRAFT_NOT_KEPT = "Your draft could not be kept on the server. Keep this page open. The editor tries again at your next edit.";

export interface KeptDraft {
  /**
   * Keep the latest state now, before a save, so the save's clear comes after it. The promise
   * settles when the server answered, with true when the server holds the state: a page that leaves for another editor of the same draft
   * waits for it (HSA-373).
   */
  flush: () => Promise<boolean>;
  /** Clear the kept draft now. */
  discard: () => void;
  /** The server now holds this body (a save kept the remainder). Null when it holds no draft. */
  held: (body: unknown) => void;
  /** One plain message while the last keep failed; null otherwise. */
  problem: string | null;
}

/**
 * The one hook that keeps an editor's draft on the server (architecture 3.8). Every editor calls
 * it with its state: the hook keeps the state a moment after each edit, and clears the kept
 * draft when the state holds no change. The page reads the kept draft (`loadDraft`) and hands it
 * to the editor, so a draft started on one device opens on another. A good save clears it on
 * the server. Server Actions run one at a time, so a flush before a save is kept before the save
 * clears it.
 *
 * The draft counts as held only after the server says so. A failed keep leaves it unheld, so the
 * next edit tries again, and `problem` carries one plain message for the editor to show.
 */
export function useKeptDraft(ref: DraftRef, body: unknown, empty: boolean, kept: unknown): KeptDraft {
  // What the server holds now, as JSON; null when it holds no draft.
  const held = useRef<string | null>(kept === null || kept === undefined ? null : JSON.stringify(kept));
  // The text of the keep that is on its way, so the same text is not sent twice.
  const sending = useRef<string | null | undefined>(undefined);
  const latest = useRef(0);
  // The keep on its way, settled once the server answers; a settled one when none is.
  const inflight = useRef<Promise<boolean>>(Promise.resolve(true));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const next = useRef<() => Promise<boolean>>(() => inflight.current);
  const [problem, setProblem] = useState<string | null>(null);
  const { kind, key } = ref;
  // What the server will hold once the keep on its way lands; what it holds now when none is.
  const target = () => (sending.current !== undefined ? sending.current : held.current);

  const write = useCallback(
    (text: string | null, value: unknown): Promise<boolean> => {
      if (text === target()) {
        // With a keep on its way, wait for it. With none, the server holds the body: `inflight`
        // may still hold an old failure, so answer true.
        return sending.current !== undefined ? inflight.current : Promise.resolve(true);
      }
      sending.current = text;
      const turn = ++latest.current;
      const sent = text === null ? discardDraftAction({ ref: { kind, key } }) : saveDraftAction({ ref: { kind, key }, body: value });
      inflight.current = sent
        .then((result) => result.ok)
        .catch(() => false)
        .then((ok) => {
          if (turn !== latest.current) return ok;
          sending.current = undefined;
          if (ok) held.current = text;
          setProblem(ok ? null : DRAFT_NOT_KEPT);
          return ok;
        });
      return inflight.current;
    },
    [kind, key],
  );

  useEffect(() => {
    const text = empty ? null : JSON.stringify(body);
    next.current = () => write(text, body);
    if (text === target()) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      next.current();
    }, KEEP_DELAY);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [body, empty, write]);

  // Leaving the editor by any way (rail, header, Back) sends the pending write now. The server
  // action runs on after the editor is gone, so the last edit is not lost.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      void next.current();
    },
    [],
  );

  return {
    flush: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      return next.current();
    },
    discard: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      void write(null, null);
    },
    held: (value) => {
      latest.current += 1;
      sending.current = undefined;
      held.current = value === null || value === undefined ? null : JSON.stringify(value);
      setProblem(null);
    },
    problem,
  };
}
