import { readFileSync } from "node:fs";
import * as Sentry from "@sentry/node";
import type { NodeOptions } from "@sentry/node";
import { parseLiveRelease } from "@/lib/health";
import { commonOptions, reportingSettings, type ReportingSettings } from "@/lib/reporting/options";

/**
 * The tag of the live release, from the ".release" file a deploy writes in the folder the server
 * runs from (`scripts/deploy/release.sh`); undefined when there is none. The path is relative to
 * the working folder: `process.cwd()` would make Next.js warn about the Edge Runtime.
 */
function liveReleaseTag(): string | undefined {
  try {
    return parseLiveRelease(readFileSync(".release", "utf8"))?.tag;
  } catch {
    return undefined;
  }
}

/** The settings from `SENTRY_DSN` and `SENTRY_ENVIRONMENT`, with the release the server knows; null with no key. */
export function serverReportingSettings(env: Readonly<Record<string, string | undefined>>): ReportingSettings | null {
  return reportingSettings(env.SENTRY_DSN, env.SENTRY_ENVIRONMENT, liveReleaseTag());
}

/**
 * Start error reporting on a server from `SENTRY_DSN` and `SENTRY_ENVIRONMENT`. Returns false,
 * and does nothing, when there is no key. `rejections` says what the SDK does with an unhandled
 * promise rejection: "warn" reports it and keeps the process (Next.js has its own handler); "none"
 * leaves it to the caller's own handler (the plain server exits, as Node does). `transport` is for
 * tests: a fake that keeps the reports.
 */
export function startServerReporting(
  env: Readonly<Record<string, string | undefined>>,
  transport?: NodeOptions["transport"],
  rejections: "warn" | "none" = "warn",
): boolean {
  const settings = serverReportingSettings(env);
  if (!settings) return false;
  Sentry.init({
    ...commonOptions(settings),
    // Another handler may exist (Next.js has its own): leave the exit to it.
    integrations: [
      Sentry.onUncaughtExceptionIntegration({ exitEvenIfOtherHandlersAreRegistered: false }),
      ...(rejections === "warn" ? [Sentry.onUnhandledRejectionIntegration({ mode: "warn" })] : []),
      Sentry.dedupeIntegration(),
      Sentry.linkedErrorsIntegration(),
    ],
    // No module hooks: nothing is instrumented, so nothing is patched at load time.
    enableRuntimeChannelInjection: false,
    ...(transport ? { transport } : {}),
  });
  return true;
}

/** The errors that this process has reported: one error is reported once, wherever it is caught. */
const reported = new WeakSet<object>();

/** Report one error, once. It does nothing when reporting is off. */
export function reportError(error: unknown): void {
  if (typeof error === "object" && error !== null) {
    if (reported.has(error)) return;
    reported.add(error);
  }
  Sentry.captureException(error);
}

/** Wait for the reports to leave: before a test reads them, or before the process exits. */
export function flushReports(timeoutMs = 2000): Promise<boolean> {
  return Sentry.flush(timeoutMs);
}

/** Stop reporting: for tests. */
export async function stopServerReporting(): Promise<void> {
  await Sentry.close();
}
