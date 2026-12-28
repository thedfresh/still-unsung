import type { ErrorEvent, EventHint, ExhaustiveDataCollection } from "@sentry/node";
import { createReportLimiter } from "@/lib/reporting/limit";
import { scrubEvent } from "@/lib/reporting/scrub";

/**
 * The settings of error reporting, shared by the two servers and the browser (HSA-27). Reporting
 * is on only when a key (DSN) is set: with none, nothing starts and nothing is sent.
 */

/** Every kind of data the SDK may collect, each set off. `satisfies` makes a new SDK key fail the type check, so we decide on it. */
const NO_DATA = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
} satisfies ExhaustiveDataCollection;

export interface ReportingSettings {
  dsn: string;
  environment: string;
  /** The live release tag, when the server knows it. */
  release?: string;
}

/** The settings from a key and an environment name; null when there is no key. */
export function reportingSettings(dsn: string | undefined, environment: string | undefined, release?: string): ReportingSettings | null {
  const key = dsn?.trim();
  if (!key) return null;
  const tag = release?.trim();
  return { dsn: key, environment: environment?.trim() || "production", ...(tag ? { release: tag } : {}) };
}

/** The options both SDKs take. No tracing, no replay, no breadcrumbs, no personal data. */
export function commonOptions(settings: ReportingSettings) {
  const limiter = createReportLimiter();
  return {
    dsn: settings.dsn,
    environment: settings.environment,
    ...(settings.release ? { release: settings.release } : {}),
    sendDefaultPii: false,
    dataCollection: NO_DATA,
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    attachStacktrace: false,
    // Only the integrations listed in each starter run: the defaults add requests, headers and breadcrumbs.
    defaultIntegrations: false as const,
    // Filter first, then count: the limiter sees only what may leave the site.
    beforeSend: (event: ErrorEvent, hint: EventHint) => {
      const clean = scrubEvent(event, hint.originalException);
      return limiter.allow(clean) ? clean : null;
    },
  };
}
