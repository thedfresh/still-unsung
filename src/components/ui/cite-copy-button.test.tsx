import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dayIso } from "@/lib/cite";
import { CiteCopyButton } from "./cite-copy-button";

const PROPS = { title: "Ripple", url: "https://example.test/songs/ripple", siteName: "StillUnsung", serverDay: "2020-01-01" };

function setClipboard(writeText: ((text: string) => Promise<void>) | undefined) {
  Object.defineProperty(navigator, "clipboard", { value: writeText ? { writeText } : undefined, configurable: true });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CiteCopyButton", () => {
  it("shows the reader's day, not the server's, in a time element", () => {
    setClipboard(undefined);
    render(<CiteCopyButton {...PROPS} />);
    const today = dayIso(new Date());
    const time = screen.getByTestId("cite-citation").querySelector("time");
    expect(time?.getAttribute("datetime")).toBe(today);
    expect(screen.getByTestId("cite-citation").textContent).not.toContain("January 1, 2020");
  });

  it("copies the text it shows, and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    render(<CiteCopyButton {...PROPS} />);
    await userEvent.click(screen.getByRole("button", { name: "Copy the citation" }));
    expect(writeText).toHaveBeenCalledWith(screen.getByTestId("cite-citation").textContent);
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Copied"));
  });

  it("says when copying fails", async () => {
    setClipboard(vi.fn().mockRejectedValue(new Error("no")));
    render(<CiteCopyButton {...PROPS} />);
    await userEvent.click(screen.getByRole("button", { name: "Copy the citation" }));
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Could not copy. Select the text instead."));
  });

  it("has no button where there is no clipboard", () => {
    setClipboard(undefined);
    render(<CiteCopyButton {...PROPS} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
