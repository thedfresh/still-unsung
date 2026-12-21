"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { citedByLabel, type CitationValues } from "@/lib/citations/cite";

/**
 * The source in hand (HSA-501): a source the curator keeps while citing many facts. While one is
 * in hand, every cite mark cites it in one click, with the page and quote last used. It lasts until
 * the curator stops it or the browser session ends (`sessionStorage`), across records.
 */
export interface SourceInHand {
  sourceId: number;
  title: string;
  /** The source that led to it (item 201), a stored one. */
  via?: { id: number; title: string } | null;
  /** The page and the quote last used with it; the next citation starts from them. */
  place: string;
  excerpt: string;
  note: string;
}

interface Hand {
  hand: SourceInHand | null;
  keep: (hand: SourceInHand) => void;
  stop: () => void;
}

const KEY = "su-source-in-hand";
const NONE: Hand = { hand: null, keep: () => undefined, stop: () => undefined };
const HandContext = createContext<Hand>(NONE);

/** The session's store: the stored text is the snapshot, so React compares plain strings. */
const listeners = new Set<() => void>();
let fallback: string | null = null;

function readText(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return fallback;
  }
}

function writeText(text: string | null) {
  fallback = text;
  try {
    if (text === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, text);
  } catch {
    // A browser with no storage still keeps it for the page's life.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function parse(text: string | null): SourceInHand | null {
  try {
    const value = JSON.parse(text ?? "null") as Partial<SourceInHand> | null;
    return value && typeof value.sourceId === "number" && typeof value.title === "string" ? { sourceId: value.sourceId, title: value.title, via: typeof value.via?.id === "number" && typeof value.via.title === "string" ? { id: value.via.id, title: value.via.title } : null, place: value.place ?? "", excerpt: value.excerpt ?? "", note: value.note ?? "" } : null;
  } catch {
    return null;
  }
}

/** Holds the source in hand for the frame. A page outside it sees none. The server renders none. */
export function SourceInHandProvider({ children }: { children: ReactNode }) {
  const text = useSyncExternalStore(subscribe, readText, () => null);
  const hand = useMemo(() => parse(text), [text]);
  const keep = useCallback((next: SourceInHand) => writeText(JSON.stringify(next)), []);
  const stop = useCallback(() => writeText(null), []);
  const value = useMemo(() => ({ hand, keep, stop }), [hand, keep, stop]);
  return <HandContext.Provider value={value}>{children}</HandContext.Provider>;
}

export const useSourceInHand = (): Hand => useContext(HandContext);

/** The citation a one-click cite adds: the source in hand, with its via source, page, quote and strength last used. */
export function valuesOfHand(hand: SourceInHand): CitationValues {
  const by = { sourceId: hand.sourceId, recordingId: null, contributorId: null, viaSourceId: hand.via?.id ?? null };
  return {
    by: { ...by, label: citedByLabel({ ...by, source: hand.title, via: hand.via?.title }), sourceTitle: hand.title, viaSourceTitle: hand.via?.title ?? null },
    place: hand.place,
    citedOn: "",
    excerpt: hand.excerpt,
    note: hand.note,
  };
}

/**
 * The blue bar across the top of the frame while a source is in hand (HSA-539): 44 px, the
 * source's name, what it does, and "Put it down". Its words wrap in a narrow window.
 */
export function SourceStrip() {
  const { hand, stop } = useSourceInHand();
  if (!hand) return null;
  return (
    <div role="status" data-source-strip className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-source px-5 py-1.5 text-small text-white">
      <span className="min-w-0 break-words">
        <strong className="font-bold">Source in hand:</strong> {hand.title} <span className="opacity-80">· every cite button uses it in one tap</span>
      </span>
      <button type="button" className="ml-auto inline-flex min-h-8 items-center rounded-control border border-white/60 px-3 font-semibold hover:bg-white/15" onClick={stop}>
        Put it down
      </button>
    </div>
  );
}
