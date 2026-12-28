import type { Instrumentation } from "next";
import { log } from "@/lib/reporting/log";
import { registerReporter, reportRegistered } from "@/lib/reporting/unexpected";

/** Start error reporting once, when the Next.js server starts. With no `SENTRY_DSN` it starts nothing (HSA-27). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError, startServerReporting } = await import("@/lib/reporting/server");
  // Code that catches an error and answers "internal" reports it through this hook (`toErrorBody`).
  registerReporter(reportError);
  startServerReporting(process.env);
}

/**
 * Every error Next.js catches on the server (a page, a route, a Server Action, the proxy): one
 * structured log line and one report. The line holds the route, never the query string, a header
 * or the error object.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  log("error", "Request failed", { method: request.method, path: request.path.split("?", 1)[0], route: context.routePath, routeType: context.routeType }, error);
  reportRegistered(error);
};
