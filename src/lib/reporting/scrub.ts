import type { ErrorEvent } from "@sentry/node";

/**
 * What may leave the site in an error report, and what may enter a log line (HSA-27). One
 * decision, used by the servers, the browser and the logs: keep the kind of error, a short first
 * line of its message and its stack; drop everything else. No request, user, cookie, header,
 * body, query string, local variable, breadcrumb or extra data goes out.
 */

/** The longest message line a report or a log line keeps. */
const MAX_MESSAGE = 200;

/** A query string or a fragment after a path or an address, to the next space or double quote. */
const QUERY_AFTER_PATH = /((?:https?:\/\/|\/)[^\s?#"'`)]*)[?#][^\s"]*/g;

/** The names of the database libraries' errors: Prisma, its driver adapters and `pg`. */
const DATABASE_ERROR_NAME = /^(Prisma|DriverAdapterError|DatabaseError|PostgresError)/i;

/** True for the name of a database error. A raw `pg` error is named "error", in small letters. */
function isDatabaseName(name: string): boolean {
  return name === "error" || DATABASE_ERROR_NAME.test(name);
}

/** A Postgres error code: five characters, as `pg` puts it in `code`. */
const POSTGRES_CODE = /^[0-9A-Z]{5}$/;

/**
 * True when the value is an error of the database library: by its name, by its class, by the
 * field Prisma puts on its errors (`clientVersion`) or by the fields of a raw Postgres error
 * (`severity`, a five-character `code`, and `routine` or `detail`).
 */
export function isDatabaseError(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const fields = value as Record<string, unknown>;
  const className = (value as { constructor?: { name?: unknown } }).constructor?.name;
  if (typeof fields.name === "string" && isDatabaseName(fields.name)) return true;
  if (typeof className === "string" && DATABASE_ERROR_NAME.test(className)) return true;
  if (typeof fields.clientVersion === "string") return true;
  return typeof fields.severity === "string" && typeof fields.code === "string" && POSTGRES_CODE.test(fields.code) && ("routine" in fields || "detail" in fields);
}

/** True when the error, or one of its causes, comes from the database library. */
export function hasDatabaseError(error: unknown, depth = 0): boolean {
  if (typeof error !== "object" || error === null || depth > 10) return false;
  if (isDatabaseError(error)) return true;
  const { cause, errors } = error as { cause?: unknown; errors?: unknown };
  return hasDatabaseError(cause, depth + 1) || (Array.isArray(errors) && errors.some((inner) => hasDatabaseError(inner, depth + 1)));
}

/**
 * The safe part of an error's message: the first line, with query strings cut, at most 200
 * characters. An error from the database library says nothing: its message can hold the values of
 * a record.
 */
export function safeMessage(name: string | undefined, message: string | undefined): string {
  if (!message || (name && isDatabaseName(name))) return "";
  const firstLine = message.split(/\r?\n/, 1)[0].replace(QUERY_AFTER_PATH, "$1");
  return firstLine.length > MAX_MESSAGE ? `${firstLine.slice(0, MAX_MESSAGE)}…` : firstLine;
}

/** The contexts that hold no personal data. */
const KEPT_CONTEXTS = ["runtime", "browser", "os"];

/** The path of a transaction name, without a query string or a fragment. */
function pathOnly(value: string): string {
  return value.split(/[?#]/, 1)[0];
}

/** The same cut for a text that may be a page address; undefined stays undefined. */
function cutAddress(value: string | undefined): string | undefined {
  return value === undefined ? undefined : pathOnly(value);
}

/**
 * Filter a report before it is sent (Sentry's `beforeSend`). It builds a new report from the parts
 * that are safe, so a part that a later SDK version adds does not leave the site.
 */
export function scrubEvent(event: ErrorEvent, original?: unknown): ErrorEvent {
  // A database error anywhere in the chain: no message at all, however the error is named.
  // For an unhandled rejection the original can be the promise, so the reported names count too.
  const noMessages = hasDatabaseError(original) || (event.exception?.values ?? []).some((value) => value.type !== undefined && isDatabaseName(value.type));
  const values = event.exception?.values?.map((value) => ({
    type: value.type,
    value: noMessages ? "" : safeMessage(value.type, value.value),
    mechanism: value.mechanism,
    stacktrace: value.stacktrace && {
      frames: value.stacktrace.frames?.map((frame) => ({
        // An error with no stack gets the page's own address as its file name: cut its query and fragment.
        filename: cutAddress(frame.filename),
        function: cutAddress(frame.function),
        module: cutAddress(frame.module),
        lineno: frame.lineno,
        colno: frame.colno,
        in_app: frame.in_app,
      })),
    },
  }));
  const contexts = Object.fromEntries(Object.entries(event.contexts ?? {}).filter(([name]) => KEPT_CONTEXTS.includes(name)));
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: event.environment,
    release: event.release,
    sdk: event.sdk,
    message: event.message === undefined ? undefined : noMessages ? "" : safeMessage(undefined, event.message),
    transaction: event.transaction === undefined ? undefined : pathOnly(event.transaction),
    exception: values && { values },
    contexts,
  };
}
