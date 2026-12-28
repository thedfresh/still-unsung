import type { BrowserOptions } from "@sentry/browser";
import { afterEach, describe, expect, it } from "vitest";
import { reportBrowserError, startBrowserReporting, stopBrowserReporting } from "@/lib/reporting/browser";

type Envelope = Parameters<ReturnType<NonNullable<BrowserOptions["transport"]>>["send"]>[0];

const DSN = "https://publickey@o0.ingest.example.invalid/1";

function fakeTransport() {
  const sent: Envelope[] = [];
  const transport: NonNullable<BrowserOptions["transport"]> = () => ({
    send: async (envelope) => {
      sent.push(envelope);
      return {};
    },
    flush: async () => true,
  });
  return { sent, transport };
}

afterEach(async () => {
  await stopBrowserReporting();
});

describe("browser reporting", () => {
  it("starts nothing with no key", () => {
    const { sent, transport } = fakeTransport();
    expect(startBrowserReporting(undefined, "staging", undefined, transport)).toBe(false);
    reportBrowserError(new Error("boom"));
    expect(sent).toHaveLength(0);
  });

  it("sends an error with no page address, query string, cookie or user agent", async () => {
    const { sent, transport } = fakeTransport();
    window.history.pushState({}, "", "/songs/x?q=PRIVATE-QUERY");
    document.cookie = "session=PRIVATE-COOKIE";
    expect(startBrowserReporting(DSN, "staging", undefined, transport)).toBe(true);
    reportBrowserError(new Error("A section failed"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const text = JSON.stringify(sent);
    expect(text).toContain("A section failed");
    for (const word of ["PRIVATE-QUERY", "PRIVATE-COOKIE", "songs/x", "user_agent", "User-Agent", "\"request\"", "\"user\"", "breadcrumbs"]) {
      expect(text).not.toContain(word);
    }
  });
});
