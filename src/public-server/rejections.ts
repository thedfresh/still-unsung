import { log } from "@/lib/reporting/log";
import { flushReports, reportError } from "@/lib/reporting/server";

export interface RejectionHooks {
  /** Report the error: Sentry when a key is set. */
  report?: (error: unknown) => void;
  /** Wait for the reports to leave, at most this long. */
  flush?: (timeoutMs: number) => Promise<unknown>;
  exit?: (code: number) => void;
}

/**
 * Keep Node's own behavior for an unhandled promise rejection: the process writes one log line
 * and exits with code 1, so PM2 starts it again. The report goes out first, with a short wait
 * (HSA-27). The Sentry SDK's "warn" mode would keep the process running.
 */
export function exitOnUnhandledRejection({ report = reportError, flush = flushReports, exit = process.exit }: RejectionHooks = {}): void {
  process.on("unhandledRejection", (reason) => {
    try {
      log("error", "[public-server] Unhandled promise rejection", {}, reason);
      report(reason);
    } catch {
      // Exit anyway.
    }
    void Promise.resolve()
      .then(() => flush(2000))
      .catch(() => undefined)
      .finally(() => exit(1));
  });
}
