import { afterEach, describe, expect, it, vi } from "vitest";
import { exitOnUnhandledRejection } from "@/public-server/rejections";

// The test runner has its own handler: keep it, and put it back after each test.
const saved = process.listeners("unhandledRejection");

afterEach(() => {
  process.removeAllListeners("unhandledRejection");
  for (const listener of saved) process.on("unhandledRejection", listener);
  vi.restoreAllMocks();
});

describe("exitOnUnhandledRejection", () => {
  it("logs, reports first, then flushes and exits with code 1, as Node does", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const steps: string[] = [];
    process.removeAllListeners("unhandledRejection");
    exitOnUnhandledRejection({
      report: () => steps.push("report"),
      flush: async () => void steps.push("flush"),
      exit: (code) => void steps.push(`exit ${code}`),
    });
    process.emit("unhandledRejection", new Error("boom"), Promise.resolve());
    await vi.waitFor(() => expect(steps).toEqual(["report", "flush", "exit 1"]));
  });

  it("exits even when the reporter fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const exit = vi.fn();
    process.removeAllListeners("unhandledRejection");
    exitOnUnhandledRejection({
      report: () => {
        throw new Error("down");
      },
      flush: async () => {
        throw new Error("down");
      },
      exit,
    });
    process.emit("unhandledRejection", new Error("boom"), Promise.resolve());
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  });
});
