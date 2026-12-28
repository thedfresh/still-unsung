/**
 * The search event of the public search (HSA-54). The one place that sends it to Umami; the search
 * box is redesigned later (HSA-647), so nothing else calls Umami. It runs in the browser only. It
 * sends nothing when the script is absent (no site ID, or the script is blocked) or when the browser
 * says "do not track". It never throws. Only the public search calls it, never the admin or the lists.
 */

/** How the visitor searched. */
export type SearchHow = "results" | "suggestion" | "typing";

export interface SearchEvent {
  words: string;
  /** Whether the archive has anything for the words. Left out when the box does not know (a suggested date may have no show). */
  found?: boolean;
  how: SearchHow;
}

/** The event's name in Umami. */
export const SEARCH_EVENT_NAME = "search";

/** The longest search text sent. */
export const MAX_SEARCH_WORDS = 100;

/** A search that repeats the same words within this time counts once (a pause, then Enter). */
export const SAME_SEARCH_MS = 60_000;

/** How long a typed text must stay as it is before it counts as a settled search. */
export const SETTLE_MS = 2_000;

const LAST_KEY = "search-event-last";

interface UmamiTracker {
  track: (name: string, data?: Record<string, string | number | boolean>) => unknown;
}

/** The words as sent: trimmed and cut; "" for an empty search. */
export function searchWords(raw: string): string {
  return raw.trim().slice(0, MAX_SEARCH_WORDS).trim();
}

function doNotTrack(): boolean {
  const flag = navigator.doNotTrack ?? (window as { doNotTrack?: string }).doNotTrack;
  return flag === "1" || flag === "yes";
}

function repeated(words: string): boolean {
  try {
    const last = JSON.parse(sessionStorage.getItem(LAST_KEY) ?? "null") as { words: string; at: number } | null;
    const same = last !== null && last.words === words.toLowerCase() && Date.now() - last.at < SAME_SEARCH_MS;
    if (!same) sessionStorage.setItem(LAST_KEY, JSON.stringify({ words: words.toLowerCase(), at: Date.now() }));
    return same;
  } catch {
    return false; // No storage: send, and risk a repeat.
  }
}

function send(event: SearchEvent): void {
  try {
    const umami = (window as { umami?: UmamiTracker }).umami;
    if (!umami || typeof umami.track !== "function" || doNotTrack()) return;
    umami.track(SEARCH_EVENT_NAME, { words: event.words, ...(event.found === undefined ? {} : { found: event.found }), how: event.how });
  } catch {
    // A tracker that fails must never break the page.
  }
}

/**
 * Record one settled search. Skips an empty search and a repeat of the same words. The script loads
 * with `defer`, so before the page has loaded the event waits for the load.
 */
export function trackSearch(event: SearchEvent): void {
  if (typeof window === "undefined") return;
  const words = searchWords(event.words);
  if (words === "") return;
  const clean = { ...event, words };
  const go = () => {
    if (!(window as { umami?: UmamiTracker }).umami || repeated(words)) return;
    send(clean);
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}
