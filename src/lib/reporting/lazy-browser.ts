import type { BrowserReportingConfig } from "@/lib/reporting/config";

/**
 * Report errors of the browser without making any page carry the reporter (HSA-27). The reporter is
 * about 31 KB gzipped. This file adds two small listeners. On the first error it asks the server
 * for the key (`/api/reporting-config`, read at run time, so a built package gets its key from the
 * server's own settings). With a key, it loads the reporter, starts it and reports that error. With
 * no key, nothing more loads.
 */

/** Where the server hands the browser its key. */
export const CONFIG_PATH = "/api/reporting-config";

/** The reporter, started once; null when the server has no key or cannot be asked. */
let reporter: Promise<typeof import("@/lib/reporting/browser") | null> | null = null;

function startReporter(): Promise<typeof import("@/lib/reporting/browser") | null> {
  reporter ??= (async () => {
    try {
      const response = await fetch(CONFIG_PATH, { credentials: "omit", cache: "no-store" });
      if (!response.ok) return null;
      const config = (await response.json()) as BrowserReportingConfig;
      if (!config.dsn) return null;
      const loaded = await import("@/lib/reporting/browser");
      return loaded.startBrowserReporting(config.dsn, config.environment, config.release) ? loaded : null;
    } catch {
      return null;
    }
  })();
  return reporter;
}

/** Report one error: the reporter starts first if it has not. */
async function report(error: unknown): Promise<void> {
  const loaded = await startReporter();
  loaded?.reportBrowserError(error);
}

/**
 * Report an error that an error boundary caught. An error with a `digest` came from the server,
 * which reported it already: report it once only.
 */
export function reportCaughtErrorLazily(error: unknown): void {
  if (typeof error === "object" && error !== null && "digest" in error && (error as { digest?: unknown }).digest) return;
  void report(error);
}

/** Listen for the first uncaught error or unhandled rejection of the page, and report it. */
export function reportBrowserErrorsLazily(): void {
  const onFirstError = (event: Event): void => {
    window.removeEventListener("error", onFirstError);
    window.removeEventListener("unhandledrejection", onFirstError);
    void report(event instanceof PromiseRejectionEvent ? event.reason : ((event as ErrorEvent).error ?? (event as ErrorEvent).message));
  };
  window.addEventListener("error", onFirstError);
  window.addEventListener("unhandledrejection", onFirstError);
}

/** Forget the started reporter: for tests. */
export function resetLazyReporting(): void {
  reporter = null;
}
