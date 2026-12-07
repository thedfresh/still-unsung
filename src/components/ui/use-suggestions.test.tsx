import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSuggestions } from "./combobox";

// HSA-421: the hook returns an answer only for the text now in the box. An old answer must not
// be offered, so a key or a click never picks from a list that does not match the box.

/** A box at "Bo" whose answers arrive when the test says: `pending[text](items)`. */
function start() {
  const pending: Record<string, (items: string[]) => void> = {};
  const fetcher = vi.fn((text: string) => new Promise<string[]>((resolve) => (pending[text] = resolve)));
  return { pending, ...renderHook(({ text }) => useSuggestions(text, fetcher, 10), { initialProps: { text: "Bo" } }) };
}

describe("useSuggestions", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("offers no old answer once the text has changed, and offers the new one when it arrives", async () => {
    const { pending, result, rerender } = start();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    await act(async () => pending["Bo"](["Bo list"]));
    expect(result.current.items).toEqual(["Bo list"]);

    // The text moves on: the "Bo" answer is not offered while "Box" is on its way.
    rerender({ text: "Box" });
    expect(result.current.items).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.items).toBeNull();

    await act(async () => pending["Box"](["Box list"]));
    expect(result.current.items).toEqual(["Box list"]);
  });

  it("drops the answer of a text that was replaced before it arrived", async () => {
    const { pending, result, rerender } = start();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    rerender({ text: "Box" });
    await act(async () => pending["Bo"](["Bo list"]));
    expect(result.current.items).toBeNull();
  });

  it("returns nothing for a blank text", () => {
    const { result } = renderHook(() => useSuggestions("  ", async () => ["x"], 10));
    expect(result.current).toEqual({ items: null, problem: null });
  });
});
