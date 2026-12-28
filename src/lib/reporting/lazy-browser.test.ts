// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const started: unknown[][] = [];
const reported: unknown[] = [];
vi.mock("@/lib/reporting/browser", () => ({
  startBrowserReporting: (...args: unknown[]) => started.push(args),
  reportBrowserError: (error: unknown) => reported.push(error),
}));

import { reportBrowserErrorsLazily } from "@/lib/reporting/lazy-browser";

afterEach(() => {
  started.length = 0;
  reported.length = 0;
  vi.restoreAllMocks();
});

describe("lazy browser reporting", () => {
  it("adds no listener with no key", () => {
    const add = vi.spyOn(window, "addEventListener");
    reportBrowserErrorsLazily(undefined, "staging");
    reportBrowserErrorsLazily(" ", "staging");
    expect(add).not.toHaveBeenCalled();
  });

  it("starts the reporter and reports on the first uncaught error only", async () => {
    const remove = vi.spyOn(window, "removeEventListener");
    reportBrowserErrorsLazily("https://publickey@o0.ingest.example.invalid/1", "staging");
    const error = new Error("An island failed");
    window.dispatchEvent(new ErrorEvent("error", { error, message: "An island failed" }));
    await vi.waitFor(() => expect(reported).toEqual([error]));
    expect(started).toEqual([["https://publickey@o0.ingest.example.invalid/1", "staging"]]);
    // The listeners are gone: the loaded reporter handles later errors itself.
    expect(remove.mock.calls.map(([type]) => type)).toEqual(["error", "unhandledrejection"]);
  });
});
