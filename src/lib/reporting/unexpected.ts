import { log } from "@/lib/reporting/log";

/**
 * An unexpected error that code caught and turned into a plain "internal" answer (`toErrorBody`):
 * one structured log line, never the error object, and one report when reporting is on (HSA-27).
 * This module does not import the reporter: the proxy and other Edge code import `errors.ts`, and
 * the reporter uses Node. The server registers its reporter at start (`registerReporter`). The
 * hook sits on `globalThis` because Next.js may load this module twice (instrumentation, routes).
 * A fault in the reporter never reaches the caller.
 */
const HOOK = Symbol.for("still-unsung.reporter");

type Hooked = { [HOOK]?: (error: unknown) => void };

/** Register the function that reports an error (`reportError`); called once at server start. */
export function registerReporter(report: (error: unknown) => void): void {
  (globalThis as Hooked)[HOOK] = report;
}

/** Report an error through the registered reporter; nothing when none is registered. A fault in the reporter is dropped. */
export function reportRegistered(error: unknown): void {
  try {
    (globalThis as Hooked)[HOOK]?.(error);
  } catch {
    // Reporting must never break the answer.
  }
}

/** One structured log line and one report of an error that code caught. */
export function logUnexpected(message: string, error: unknown): void {
  try {
    log("error", message, {}, error);
  } catch {
    // A fault in the log must not stop the report, or the answer.
  }
  reportRegistered(error);
}
