// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const started: unknown[][] = [];
const reported: unknown[] = [];
vi.mock("@/lib/reporting/browser", () => ({
  startBrowserReporting: (...args: unknown[]) => started.push(args),
  reportBrowserError: (error: unknown) => reported.push(error),
}));

import { reportBrowserErrorsLazily, reportCaughtErrorLazily, resetLazyReporting } from "@/lib/reporting/lazy-browser";

const DSN = "https://publickey@o0.ingest.example.invalid/1";

/** Make the server answer `/api/reporting-config` with this object. */
function serverConfig(config: object, ok = true) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(config), { status: ok ? 200 : 500 }));
}

/** The listeners a test adds to the window: removed after it, so one test does not hear another's error. */
const added: [string, EventListenerOrEventListenerObject][] = [];

beforeEach(() => {
  resetLazyReporting();
  const original = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((type: string, listener: EventListenerOrEventListenerObject) => {
    added.push([type, listener]);
    original(type, listener);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const [type, listener] of added.splice(0)) window.removeEventListener(type, listener);
  started.length = 0;
  reported.length = 0;
  vi.restoreAllMocks();
});

describe("lazy browser reporting", () => {
  it("adds only two small listeners and loads nothing at the start", () => {
    const fetchSpy = serverConfig({ dsn: DSN });
    reportBrowserErrorsLazily();
    expect(added.map(([type]) => type)).toEqual(["error", "unhandledrejection"]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(started).toEqual([]);
  });

  it("reads the key from the server on the first error, then starts the reporter and reports it", async () => {
    const fetchSpy = serverConfig({ dsn: DSN, environment: "staging", release: "release-2026-12-10" });
    const remove = vi.spyOn(window, "removeEventListener");
    reportBrowserErrorsLazily();
    const error = new Error("An island failed");
    window.dispatchEvent(new ErrorEvent("error", { error, message: "An island failed" }));
    await vi.waitFor(() => expect(reported).toEqual([error]));
    expect(fetchSpy.mock.calls[0][0]).toBe("/api/reporting-config");
    // The site's password goes with the request: without it, a protected site answers 401.
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ credentials: "same-origin" });
    expect(started).toEqual([[DSN, "staging", "release-2026-12-10"]]);
    // The listeners are gone: the loaded reporter handles later errors itself.
    expect(remove.mock.calls.map(([type]) => type)).toEqual(["error", "unhandledrejection"]);
  });

  it("loads no reporter when the server has no key", async () => {
    const fetchSpy = serverConfig({});
    reportBrowserErrorsLazily();
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("x"), message: "x" }));
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(started).toEqual([]);
    expect(reported).toEqual([]);
  });

  it("does nothing when the server cannot be asked", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    reportCaughtErrorLazily(new Error("x"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(started).toEqual([]);
  });

  it("reports a caught render error once, and not one the server reported (it has a digest)", async () => {
    serverConfig({ dsn: DSN });
    const error = new Error("A section failed");
    reportCaughtErrorLazily(error);
    reportCaughtErrorLazily(Object.assign(new Error("Server render failed"), { digest: "123" }));
    await vi.waitFor(() => expect(reported).toEqual([error]));
    expect(started).toHaveLength(1);
  });

  it("does not report an uncaught error that the server reported, and still hears the next one", async () => {
    serverConfig({ dsn: DSN });
    reportBrowserErrorsLazily();
    window.dispatchEvent(new ErrorEvent("error", { error: Object.assign(new Error("Server render failed"), { digest: "123" }) }));
    const error = new Error("An island failed");
    window.dispatchEvent(new ErrorEvent("error", { error }));
    await vi.waitFor(() => expect(reported).toEqual([error]));
  });

  it("asks again at the next error when the server did not answer, three times at most", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 502 }));
    reportBrowserErrorsLazily();
    // The test runner counts an error that no listener hears as its own failure.
    window.addEventListener("error", () => {});
    for (let n = 1; n <= 5; n += 1) {
      window.dispatchEvent(new ErrorEvent("error", { error: new Error(`Error ${n}`) }));
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(started).toEqual([]);
  });
});
