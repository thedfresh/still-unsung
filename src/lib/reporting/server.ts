import * as Sentry from "@sentry/node";
import type { NodeOptions } from "@sentry/node";
import { commonOptions, reportingSettings } from "@/lib/reporting/options";

/**
 * Start error reporting on a server from `SENTRY_DSN` and `SENTRY_ENVIRONMENT`. Returns false,
 * and does nothing, when there is no key. `transport` is for tests: a fake that keeps the reports.
 */
export function startServerReporting(env: Readonly<Record<string, string | undefined>>, transport?: NodeOptions["transport"]): boolean {
  const settings = reportingSettings(env.SENTRY_DSN, env.SENTRY_ENVIRONMENT);
  if (!settings) return false;
  Sentry.init({
    ...commonOptions(settings),
    // Another handler may exist (Next.js has its own): leave the exit to it.
    integrations: [
      Sentry.onUncaughtExceptionIntegration({ exitEvenIfOtherHandlersAreRegistered: false }),
      Sentry.onUnhandledRejectionIntegration({ mode: "warn" }),
      Sentry.dedupeIntegration(),
      Sentry.linkedErrorsIntegration(),
    ],
    // No module hooks: nothing is instrumented, so nothing is patched at load time.
    enableRuntimeChannelInjection: false,
    ...(transport ? { transport } : {}),
  });
  return true;
}

/** Report one error. It does nothing when reporting is off. */
export function reportError(error: unknown): void {
  Sentry.captureException(error);
}

/** Wait for the reports to leave: before a test reads them. */
export function flushReports(timeoutMs = 2000): Promise<boolean> {
  return Sentry.flush(timeoutMs);
}

/** Stop reporting: for tests. */
export async function stopServerReporting(): Promise<void> {
  await Sentry.close();
}
