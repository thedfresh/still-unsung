import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyButton, NOT_COPIED } from "./copy-button";

// HSA-348: the copy button says what happened, also when the page has no clipboard.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const stubClipboard = (clipboard: unknown) => vi.stubGlobal("navigator", { ...navigator, clipboard });

describe("CopyButton", () => {
  it("copies the value and says Copied", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard({ writeText });
    const { getByRole } = render(<CopyButton value="ref-1" label="Copy the reference" />);
    await act(async () => fireEvent.click(getByRole("button", { name: "Copy the reference" })));
    expect(writeText).toHaveBeenCalledWith("ref-1");
    expect(getByRole("status").textContent).toBe("Copied");
  });

  it("says Not copied when the page has no clipboard (not on https), and does not throw", () => {
    stubClipboard(undefined);
    const { getByRole } = render(<CopyButton value="ref-1" label="Copy the reference" />);
    fireEvent.click(getByRole("button", { name: "Copy the reference" }));
    expect(getByRole("status").textContent).toBe(NOT_COPIED);
  });

  it("says Not copied when the browser refuses", async () => {
    stubClipboard({ writeText: () => Promise.reject(new Error("denied")) });
    const { getByRole } = render(<CopyButton value="ref-1" label="Copy the reference" />);
    await act(async () => fireEvent.click(getByRole("button", { name: "Copy the reference" })));
    expect(getByRole("status").textContent).toBe(NOT_COPIED);
  });
});
