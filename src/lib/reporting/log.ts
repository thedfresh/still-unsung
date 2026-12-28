import { hasDatabaseError, safeMessage } from "@/lib/reporting/scrub";

/**
 * Structured logs of both servers (HSA-27): one JSON object per line, on standard output (info) or
 * standard error (warn, error). A line holds a fixed message, the plain fields the caller passes
 * and, for an error, only its name, code, safe first line and stack frames. Never the error
 * object itself: it can hold record data.
 */

export type LogLevel = "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null | undefined>;

const MAX_FIELD = 300;
const MAX_FRAMES = 10;

/** The part of an error that is safe to log. */
export function errorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: typeof error };
  const code = (error as { code?: unknown }).code;
  const frames = (error.stack ?? "").split("\n").filter((line) => line.startsWith("    at ")).slice(0, MAX_FRAMES).map((line) => line.trim());
  return {
    name: error.name,
    ...(typeof code === "string" || typeof code === "number" ? { code } : {}),
    message: hasDatabaseError(error) ? "" : safeMessage(error.name, error.message),
    stack: frames,
  };
}

/** One log line as text. A long text field is cut. */
export function logText(level: LogLevel, message: string, fields: LogFields = {}, error?: unknown, now: () => Date = () => new Date()): string {
  const plain: LogFields = {};
  for (const [key, value] of Object.entries(fields)) plain[key] = typeof value === "string" && value.length > MAX_FIELD ? `${value.slice(0, MAX_FIELD)}…` : value;
  return JSON.stringify({ time: now().toISOString(), level, message, ...plain, ...(error === undefined ? {} : { error: errorFields(error) }) });
}

/** Write one log line. */
export function log(level: LogLevel, message: string, fields?: LogFields, error?: unknown): void {
  const line = logText(level, message, fields, error);
  if (level === "info") console.log(line);
  else console.error(line);
}
