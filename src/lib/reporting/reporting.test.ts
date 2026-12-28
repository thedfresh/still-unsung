import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Sentry from "@sentry/node";
import type { ErrorEvent, NodeOptions } from "@sentry/node";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorFields, logText } from "@/lib/reporting/log";
import { reportingSettings } from "@/lib/reporting/options";
import { flushReports, reportError, startServerReporting, stopServerReporting } from "@/lib/reporting/server";
import { MAX_ALL_ERRORS, MAX_SAME_ERROR, WINDOW_MS, createReportLimiter } from "@/lib/reporting/limit";
import { isDatabaseError, safeMessage, scrubEvent } from "@/lib/reporting/scrub";

type Envelope = Parameters<ReturnType<NonNullable<NodeOptions["transport"]>>["send"]>[0];

const DSN ="https://publickey@o0.ingest.example.invalid/1";

/** A fake transport: it keeps every envelope in memory and sends nothing. */
function fakeTransport() {
  const sent: Envelope[] = [];
  const transport = () => ({
    send: async (envelope: Envelope) => {
      sent.push(envelope);
      return {};
    },
    flush: async () => true,
  });
  return { sent, transport };
}

/** The error events in the envelopes, as one text each. */
function eventTexts(sent: Envelope[]): string[] {
  return sent.flatMap(([, items]) => items.filter(([header]) => header.type === "event").map(([, payload]) => JSON.stringify(payload)));
}

afterEach(async () => {
  await stopServerReporting();
});

describe("reporting settings", () => {
  it("is off with no key or a blank key", () => {
    expect(reportingSettings(undefined, "staging")).toBeNull();
    expect(reportingSettings("  ", "staging")).toBeNull();
  });

  it("reads the key and the environment name", () => {
    expect(reportingSettings(DSN, "staging")).toEqual({ dsn: DSN, environment: "staging" });
    expect(reportingSettings(DSN, undefined)?.environment).toBe("production");
  });
});

describe("server reporting", () => {
  it("starts nothing and sends nothing with no key", async () => {
    const { sent, transport } = fakeTransport();
    expect(startServerReporting({}, transport)).toBe(false);
    expect(() => reportError(new Error("boom"))).not.toThrow();
    await flushReports();
    expect(sent).toHaveLength(0);
  });

  it("sends an uncaught error when a key is set", async () => {
    const { sent, transport } = fakeTransport();
    expect(startServerReporting({ SENTRY_DSN: DSN, SENTRY_ENVIRONMENT: "staging" }, transport)).toBe(true);
    reportError(new TypeError("Cannot read the setlist"));
    await flushReports();
    const [text] = eventTexts(sent);
    expect(text).toContain("TypeError");
    expect(text).toContain("Cannot read the setlist");
    expect(text).toContain("staging");
  });

  it("sends no IP address, cookie, header, body, query string, user detail or record text", async () => {
    const { sent, transport } = fakeTransport();
    startServerReporting({ SENTRY_DSN: DSN }, transport);
    const secret = "PRIVATE-NOTE-TEXT";
    Sentry.withScope((scope) => {
      scope.setUser({ id: "7", email: "curator@example.invalid", ip_address: "203.0.113.9", username: "curator" });
      scope.setExtra("record", { note: secret });
      scope.setContext("record", { note: secret });
      scope.setTag("note", secret);
      scope.setSDKProcessingMetadata({
        normalizedRequest: {
          url: `https://example.invalid/shows?q=${secret}`,
          method: "POST",
          query_string: `q=${secret}`,
          cookies: { session: secret },
          headers: { cookie: `session=${secret}`, authorization: `Bearer ${secret}`, "x-forwarded-for": "203.0.113.9" },
          data: { note: secret },
        },
      });
      Sentry.addBreadcrumb({ message: secret });
      const error = new Error(`Failed to save\nthe note was ${secret}`);
      Object.assign(error, { code: "E_SAVE" });
      Sentry.captureException(error);
    });
    // A database error: its message can hold record values.
    const database = new Error(`Unique constraint failed on the fields: (note)=(${secret})`);
    database.name = "PrismaClientKnownRequestError";
    reportError(database);
    await flushReports();

    const texts = eventTexts(sent);
    expect(texts).toHaveLength(2);
    for (const text of texts) {
      expect(text).not.toContain(secret);
      for (const word of ["203.0.113.9", "curator", "cookie", "authorization", "Bearer", "query_string", "\"request\"", "\"user\"", "\"breadcrumbs\"", "\"extra\"", "\"vars\"", "server_name"]) {
        expect(text).not.toContain(word);
      }
    }
    expect(texts[0]).toContain("Failed to save");
  });

  it("sends no query string in a message", async () => {
    const { sent, transport } = fakeTransport();
    startServerReporting({ SENTRY_DSN: DSN }, transport);
    reportError(new Error("Next.js did not answer for /shows?q=hunter-secret"));
    await flushReports();
    const [text] = eventTexts(sent);
    expect(text).toContain("/shows");
    expect(text).not.toContain("hunter-secret");
  });
});

describe("what a report holds", () => {
  it("cuts the search text and fragment from a file name that is the page's address", async () => {
    const { sent, transport } = fakeTransport();
    startServerReporting({ SENTRY_DSN: DSN }, transport);
    // An error with no stack: the SDK may name the page itself as the file.
    const error = new Error("An inline script failed");
    error.stack = "Error: An inline script failed\n    at https://example.invalid/songs/x?q=PRIVATE-QUERY#PRIVATE-HASH:1:2";
    reportError(error);
    await flushReports();
    const [text] = eventTexts(sent);
    expect(text).toContain("/songs/x");
    expect(text).not.toContain("PRIVATE-QUERY");
    expect(text).not.toContain("PRIVATE-HASH");
  });

  it("cuts the address in a frame's filename, module and function", () => {
    const event = {
      exception: { values: [{ type: "Error", value: "x", stacktrace: { frames: [{ filename: "https://e.invalid/a?q=S1", module: "https://e.invalid/b#S2", function: "https://e.invalid/c?q=S3" }] } }] },
    } as ErrorEvent;
    const text = JSON.stringify(scrubEvent(event));
    for (const secret of ["S1", "S2", "S3"]) expect(text).not.toContain(secret);
  });

  it("sends no message of any database-library error, also as a cause", async () => {
    const { sent, transport } = fakeTransport();
    startServerReporting({ SENTRY_DSN: DSN }, transport);
    const secret = "PRIVATE-NOTE-TEXT";
    const adapter = Object.assign(new Error(`value (${secret})`), { name: "DriverAdapterError" });
    const raw = Object.assign(new Error(`duplicate key value (${secret})`), { severity: "ERROR", code: "23505", detail: `Key (note)=(${secret})`, routine: "_bt_check_unique" });
    const wrapped = new Error(`Save failed (${secret})`, { cause: raw });
    for (const error of [adapter, raw, wrapped]) reportError(error);
    await flushReports();
    const texts = eventTexts(sent);
    expect(texts).toHaveLength(3);
    for (const text of texts) expect(text).not.toContain(secret);
  });

  it("recognizes a database error by name, class or fields", () => {
    expect(isDatabaseError(Object.assign(new Error("x"), { name: "DriverAdapterError" }))).toBe(true);
    expect(isDatabaseError(Object.assign(new Error("x"), { clientVersion: "7.0.0" }))).toBe(true);
    expect(isDatabaseError(Object.assign(new Error("x"), { severity: "ERROR", code: "23505", detail: "d" }))).toBe(true);
    expect(isDatabaseError(new Error("x"))).toBe(false);
    expect(isDatabaseError(Object.assign(new Error("x"), { code: "E_SAVE" }))).toBe(false);
  });

  it("sends no message of a raw Postgres error when the original is only a rejected promise", () => {
    const event = { type: undefined, exception: { values: [{ type: "error", value: "Key (name)=(private words) exists" }, { type: "Error", value: "Save failed: private words" }] } } as ErrorEvent;
    expect(scrubEvent(event, Promise.resolve()).exception?.values?.map((value) => value.value)).toEqual(["", ""]);
  });

  it("logs no message of an error whose cause is a database error", () => {
    const cause = Object.assign(new Error("Key (name)=(private words) exists"), { name: "DriverAdapterError" });
    expect(errorFields(new Error("Save failed: private words", { cause })).message).toBe("");
  });

  it("logs no message of a database error", () => {
    const error = Object.assign(new Error("duplicate (PRIVATE-NOTE-TEXT)"), { severity: "ERROR", code: "23505", detail: "d" });
    expect(logText("error", "Request failed", {}, error)).not.toContain("PRIVATE-NOTE-TEXT");
  });

  it("reports the same error object once", async () => {
    const { sent, transport } = fakeTransport();
    startServerReporting({ SENTRY_DSN: DSN }, transport);
    const error = new Error("Seen twice");
    reportError(error);
    reportError(error);
    await flushReports();
    expect(eventTexts(sent)).toHaveLength(1);
  });

  it("sets the release name from the server's release file", async () => {
    const { sent, transport } = fakeTransport();
    const dir = mkdtempSync(join(tmpdir(), "release-"));
    writeFileSync(join(dir, ".release"), JSON.stringify({ tag: "release-2026-12-10", commit: "a".repeat(40) }));
    const before = process.cwd();
    process.chdir(dir);
    try {
      startServerReporting({ SENTRY_DSN: DSN }, transport);
    } finally {
      process.chdir(before);
    }
    reportError(new Error("With a release"));
    await flushReports();
    expect(eventTexts(sent)[0]).toContain("release-2026-12-10");
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("the report limit", () => {
  const event = (value: string) => ({ exception: { values: [{ type: "Error", value }] } }) as ErrorEvent;

  it("lets the same error go out a few times a minute, then drops it", () => {
    let time = 0;
    const limiter = createReportLimiter(() => time);
    const results = Array.from({ length: MAX_SAME_ERROR + 2 }, () => limiter.allow(event("outage")));
    expect(results).toEqual([true, true, true, false, false]);
    expect(limiter.allow(event("another error"))).toBe(true);
    time += WINDOW_MS;
    expect(limiter.allow(event("outage"))).toBe(true);
  });

  it("limits all errors together, also when each message differs", () => {
    const limiter = createReportLimiter(() => 0);
    const sent = Array.from({ length: MAX_ALL_ERRORS + 10 }, (_, n) => limiter.allow(event(`record ${n}`))).filter(Boolean);
    expect(sent).toHaveLength(MAX_ALL_ERRORS);
  });
});

describe("safeMessage", () => {
  it("cuts a whole query string and a fragment, also on the home page's address", () => {
    expect(safeMessage("Error", "Failed at /shows?q=(live)+o'clock now")).toBe("Failed at /shows now");
    expect(safeMessage("Error", "Failed at https://example.test/?q=words")).toBe("Failed at https://example.test/");
    expect(safeMessage("Error", "Failed at /shows#typed")).toBe("Failed at /shows");
  });

  it("keeps the first line, cut at 200 characters", () => {
    expect(safeMessage("Error", "first\nsecond")).toBe("first");
    expect(safeMessage("Error", "x".repeat(300))).toHaveLength(201);
  });

  it("says nothing for a database error", () => {
    expect(safeMessage("PrismaClientValidationError", "Argument note: text")).toBe("");
  });
});

describe("structured logs", () => {
  const now = () => new Date("2026-12-28T10:00:00Z");

  it("writes one JSON object per line", () => {
    const line = logText("info", "Listening", { port: 3100, reporting: false }, undefined, now);
    expect(line).not.toContain("\n");
    expect(JSON.parse(line)).toEqual({ time: "2026-12-28T10:00:00.000Z", level: "info", message: "Listening", port: 3100, reporting: false });
  });

  it("logs an error by its name, code, safe message and stack frames, never the object", () => {
    const secret = "PRIVATE-NOTE-TEXT";
    const error = Object.assign(new Error(`Save failed\n${secret}`), { code: "E_SAVE", record: { note: secret } });
    const line = logText("error", "Request failed", { path: "/admin/shows" }, error, now);
    const parsed = JSON.parse(line) as { error: { name: string; code: string; message: string; stack: string[] } };
    expect(parsed.error).toMatchObject({ name: "Error", code: "E_SAVE", message: "Save failed" });
    expect(parsed.error.stack.every((frame) => frame.startsWith("at "))).toBe(true);
    expect(line).not.toContain(secret);
  });

  it("logs only the type of a value that is not an error", () => {
    expect(errorFields({ note: "PRIVATE-NOTE-TEXT" })).toEqual({ name: "object" });
  });

  it("writes errors to standard error and info to standard output", async () => {
    const { log } = await import("@/lib/reporting/log");
    const out = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    log("info", "a");
    log("error", "b");
    expect(out).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledTimes(1);
    out.mockRestore();
    err.mockRestore();
  });
});
