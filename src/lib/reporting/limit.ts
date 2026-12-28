import type { ErrorEvent } from "@sentry/node";

/**
 * A limit on the reports of one process (HSA-27): the same error goes out at most a few times a
 * minute, so an outage does not use up the monthly quota of the Sentry plan.
 */

/** The reports of the same error that one process sends in one window. */
export const MAX_SAME_ERROR = 3;
/** The reports of all errors together that one process sends in one window: messages that differ only in an ID count here. */
export const MAX_ALL_ERRORS = 30;
/** The length of the window, in milliseconds. */
export const WINDOW_MS = 60_000;
/** The most distinct errors the limiter remembers at one time. */
const MAX_KEYS = 200;

/** What makes two events the same error: type, first message line and the top stack frame. */
function sameErrorKey(event: ErrorEvent): string {
  const first = event.exception?.values?.at(-1);
  const frame = first?.stacktrace?.frames?.at(-1);
  return [first?.type ?? "", first?.value ?? event.message ?? "", frame?.filename ?? "", frame?.lineno ?? ""].join("|");
}

/** A limiter: `allow` is true for the first few events of one error in a window. */
export function createReportLimiter(now: () => number = Date.now): { allow: (event: ErrorEvent) => boolean } {
  const seen = new Map<string, { start: number; count: number }>();
  let all = { start: -Infinity, count: 0 };
  /** Count one report in the limit of all errors together. */
  const underTotal = (time: number): boolean => {
    if (time - all.start >= WINDOW_MS) all = { start: time, count: 0 };
    all.count += 1;
    return all.count <= MAX_ALL_ERRORS;
  };
  return {
    allow(event) {
      const key = sameErrorKey(event);
      const time = now();
      const entry = seen.get(key);
      if (!entry || time - entry.start >= WINDOW_MS) {
        if (seen.size >= MAX_KEYS) {
          for (const [name, old] of seen) if (time - old.start >= WINDOW_MS) seen.delete(name);
          if (seen.size >= MAX_KEYS) seen.clear();
        }
        seen.set(key, { start: time, count: 1 });
        return underTotal(time);
      }
      entry.count += 1;
      return entry.count <= MAX_SAME_ERROR && underTotal(time);
    },
  };
}
