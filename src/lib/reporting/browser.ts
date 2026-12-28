import * as Sentry from "@sentry/browser";
import type { BrowserOptions } from "@sentry/browser";
import { commonOptions, reportingSettings } from "@/lib/reporting/options";

/**
 * Report uncaught errors of the browser (HSA-27). Only the handlers for uncaught errors and
 * unhandled promise rejections run: no replay, no tracing, no breadcrumbs. `dsn` and `environment`
 * come from the build (`NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`). `transport` is
 * for tests.
 */
export function startBrowserReporting(dsn: string | undefined, environment: string | undefined, transport?: BrowserOptions["transport"]): boolean {
  const settings = reportingSettings(dsn, environment);
  if (!settings) return false;
  Sentry.init({
    ...commonOptions(settings),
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
