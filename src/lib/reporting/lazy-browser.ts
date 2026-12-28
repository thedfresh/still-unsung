/**
 * Report uncaught errors of a public page without making every page carry the reporter (HSA-27).
 * The reporter is about 31 KB gzipped. This file adds two small listeners; on the first uncaught
 * error or unhandled rejection it loads the reporter, starts it and reports that error. With no
 * key it adds nothing.
 */
export function reportBrowserErrorsLazily(dsn: string | undefined, environment: string | undefined): void {
  if (!dsn?.trim()) return;
  const onFirstError = (event: Event): void => {
    window.removeEventListener("error", onFirstError);
    window.removeEventListener("unhandledrejection", onFirstError);
    const error = event instanceof PromiseRejectionEvent ? event.reason : ((event as ErrorEvent).error ?? (event as ErrorEvent).message);
    void import("@/lib/reporting/browser").then(({ startBrowserReporting, reportBrowserError }) => {
      startBrowserReporting(dsn, environment);
      reportBrowserError(error);
    });
  };
  window.addEventListener("error", onFirstError);
  window.addEventListener("unhandledrejection", onFirstError);
}
