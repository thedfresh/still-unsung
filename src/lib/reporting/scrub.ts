import type { ErrorEvent } from "@sentry/node";

/**
 * What may leave the site in an error report, and what may enter a log line (HSA-27). One
 * decision, used by the servers, the browser and the logs: keep the kind of error, a short first
 * line of its message and its stack; drop everything else. No request, user, cookie, header,
 * body, query string, local variable, breadcrumb or extra data goes out.
 */

/** The longest message line a report or a log line keeps. */
const MAX_MESSAGE = 200;

/** A query string after a path or an address. */
const QUERY_AFTER_PATH = /((?:https?:\/\/|\/)[^\s?#"'`)]+)\?[^\s"'`)]*/g;

/**
 * The safe part of an error's message: the first line, with query strings cut, at most 200
 * characters. An error from the database library says nothing: its message can hold the values of
 * a record.
 */
export function safeMessage(name: string | undefined, message: string | undefined): string {
  if (!message || (name && /^Prisma/i.test(name))) return "";
  const firstLine = message.split(/\r?\n/, 1)[0].replace(QUERY_AFTER_PATH, "$1");
  return firstLine.length > MAX_MESSAGE ? `${firstLine.slice(0, MAX_MESSAGE)}…` : firstLine;
}

/** The contexts that hold no personal data. */
const KEPT_CONTEXTS = ["runtime", "browser", "os"];

/** The path of a transaction name, without a query string or a fragment. */
function pathOnly(value: string): string {
  return value.split(/[?#]/, 1)[0];
}

/**
 * Filter a report before it is sent (Sentry's `beforeSend`). It builds a new report from the parts
 * that are safe, so a part that a later SDK version adds does not leave the site.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const values = event.exception?.values?.map((value) => ({
    type: value.type,
    value: safeMessage(value.type, value.value),
    mechanism: value.mechanism,
    stacktrace: value.stacktrace && {
      frames: value.stacktrace.frames?.map((frame) => ({
        filename: frame.filename,
        function: frame.function,
        module: frame.module,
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
    message: event.message === undefined ? undefined : safeMessage(undefined, event.message),
    transaction: event.transaction === undefined ? undefined : pathOnly(event.transaction),
    exception: values && { values },
    contexts,
  };
}
