/**
 * What one answer from an outside site means for a link (HSA-657). The one place that decides
 * "gone", "moved", "refused" and "temporary"; the check and the admin list both read it.
 */

export type LinkOutcomeName = "OK" | "GONE" | "MOVED" | "REFUSED" | "TEMPORARY" | "SKIPPED";

/** The outcomes that count as a failed run. A broken link has failed in two runs in a row. */
export const FAILED_OUTCOMES: readonly LinkOutcomeName[] = ["GONE", "MOVED", "REFUSED", "TEMPORARY"];

/** The runs in a row that must fail before the list shows a link. */
export const RUNS_TO_BREAK = 2;

/** The words of the admin list, one for each outcome. */
export const OUTCOME_WORDS: Record<LinkOutcomeName, string> = {
  OK: "Works",
  GONE: "Gone",
  MOVED: "Moved to a new address",
  REFUSED: "Refuses automatic checks",
  TEMPORARY: "Not answering",
  SKIPPED: "Not checked (the site's robots rules)",
};

/** The order of the groups in the admin list: the surest breaks first. */
export const OUTCOME_ORDER: readonly LinkOutcomeName[] = ["GONE", "MOVED", "TEMPORARY", "REFUSED"];

/** One answer, or the reason there was none. */
export interface Answer {
  /** The final HTTP status, or null when the site did not answer (a timeout, no such host). */
  status: number | null;
  /** True when the site does not exist (the name does not resolve). */
  noSuchHost?: boolean;
  /** The final address after the redirects. */
  finalUrl: string;
  /** True when one redirect on the way said "for good" (301 or 308). */
  movedForGood: boolean;
}

export interface Verdict {
  outcome: LinkOutcomeName;
  httpStatus: number | null;
  movedTo: string | null;
}

/** An address with no difference that a reader would notice: the scheme, "www." and a last slash. */
export function sameAddress(a: string, b: string): boolean {
  const norm = (value: string) => {
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^www\./i, "").toLowerCase();
      return `${host}${url.port}${url.pathname.replace(/\/+$/, "")}${url.search}`;
    } catch {
      return value;
    }
  };
  return norm(a) === norm(b);
}

/** Turn one answer into the verdict about the link. */
export function judge(url: string, answer: Answer): Verdict {
  const { status, finalUrl } = answer;
  if (status === null) {
    return { outcome: answer.noSuchHost ? "GONE" : "TEMPORARY", httpStatus: null, movedTo: null };
  }
  if (status >= 200 && status < 300) {
    if (answer.movedForGood && !sameAddress(url, finalUrl)) return { outcome: "MOVED", httpStatus: status, movedTo: finalUrl };
    return { outcome: "OK", httpStatus: status, movedTo: null };
  }
  if (status === 404 || status === 410) return { outcome: "GONE", httpStatus: status, movedTo: null };
  // 401, 403, 429 and the 999 of some big sites: the site refuses a program, not a reader.
  if (status === 401 || status === 403 || status === 429 || status === 999) return { outcome: "REFUSED", httpStatus: status, movedTo: null };
  return { outcome: "TEMPORARY", httpStatus: status, movedTo: null };
}

/** Two runs closer than this are one run for the count: a second run the same day proves nothing. */
export const MIN_RUN_GAP_MS = 20 * 60 * 60 * 1000;

/**
 * What a run does to the count of failed runs in a row. `msSinceLast` is the time since the
 * address was last asked, or null when it never was.
 */
export function nextFailedRuns(before: number, outcome: LinkOutcomeName, msSinceLast: number | null = null): number {
  if (!FAILED_OUTCOMES.includes(outcome)) return 0;
  if (before > 0 && msSinceLast !== null && msSinceLast < MIN_RUN_GAP_MS) return before;
  return before + 1;
}

/** True when the link shows in the admin list: it failed in enough runs in a row. */
export function isBroken(failedRuns: number): boolean {
  return failedRuns >= RUNS_TO_BREAK;
}
