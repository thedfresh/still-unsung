import * as Sentry from "@sentry/browser";
import type { BrowserOptions } from "@sentry/browser";
import { isServerReported } from "@/lib/reporting/lazy-browser";
import { commonOptions, reportingSettings } from "@/lib/reporting/options";

/**
 * Report uncaught errors of the browser (HSA-27). Only the handlers for uncaught errors and
 * unhandled promise rejections run: no replay, no tracing, no breadcrumbs. The key, environment
 * and release come from the server at run time (`lazy-browser.ts`). `transport` is for tests.
 */
export function startBrowserReporting(
  dsn: string | undefined,
  environment: string | undefined,
  release?: string,
  transport?: BrowserOptions["transport"],
): boolean {
  const settings = reportingSettings(dsn, environment, release);
  if (!settings) return false;
  const options = commonOptions(settings);
  Sentry.init({
    ...options,
    // The server reported an error with a digest already.
    beforeSend: (event, hint) => (isServerReported(hint.originalException) ? null : options.beforeSend(event, hint)),
    integrations: [Sentry.globalHandlersIntegration(), Sentry.dedupeIntegration(), Sentry.linkedErrorsIntegration()],
    ...(transport ? { transport } : {}),
  });
  return true;
}

/** Report one error that an error boundary caught. It does nothing when reporting is off. */
export function reportBrowserError(error: unknown): void {
  Sentry.captureException(error);
}

/** Wait for the reports to leave, and stop: for tests. */
export async function stopBrowserReporting(): Promise<void> {
  await Sentry.close();
}
