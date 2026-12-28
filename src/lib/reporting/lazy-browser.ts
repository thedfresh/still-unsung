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

/** How often a page asks for the key when the server does not answer. */
const MAX_TRIES = 3;

/** The reporter, started once; it gives null when the server has no key or did not answer. */
let reporter: Promise<typeof import("@/lib/reporting/browser") | null> | null = null;
let failures = 0;

/** After a failed try, the next error asks again, a few times at most. */
function failedTry(): null {
  failures += 1;
  if (failures < MAX_TRIES) reporter = null;
  return null;
}

/** True for an error that the server reported already: Next.js puts a `digest` on it. */
export function isServerReported(error: unknown): boolean {
  return typeof error === "object" && error !== null && Boolean((error as { digest?: unknown }).digest);
}

function startReporter(): Promise<typeof import("@/lib/reporting/browser") | null> {
  reporter ??= (async () => {
    try {
      // The site's own password (Basic Auth, on staging and before the launch) must go with the request.
      const response = await fetch(CONFIG_PATH, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) return failedTry();
      const config = (await response.json()) as BrowserReportingConfig;
      if (!config.dsn) return null;
      const loaded = await import("@/lib/reporting/browser");
      return loaded.startBrowserReporting(config.dsn, config.environment, config.release) ? loaded : null;
    } catch {
      return failedTry();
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
  if (isServerReported(error)) return;
  void report(error);
}

/**
 * Listen for uncaught errors and unhandled rejections of the page, and report them. The listeners
 * go when the question of the key is settled: the started reporter has its own.
 */
export function reportBrowserErrorsLazily(): void {
  const onError = (event: Event): void => {
    const error: unknown = event.type === "unhandledrejection" ? (event as PromiseRejectionEvent).reason : ((event as ErrorEvent).error ?? (event as ErrorEvent).message);
    if (isServerReported(error)) return;
    void report(error).then(() => {
      if (reporter === null) return;
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onError);
    });
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onError);
}

/** Forget the started reporter: for tests. */
export function resetLazyReporting(): void {
  reporter = null;
  failures = 0;
}
