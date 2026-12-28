import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchBox } from "@/components/ui/search-box";
import { MAX_SEARCH_WORDS, SETTLE_MS, searchWords, trackSearch } from "@/lib/search-event";

vi.mock("@/components/ui/page-address", () => ({ useGoTo: () => vi.fn() }));

const track = vi.fn();

function setDoNotTrack(value: string | null) {
  Object.defineProperty(navigator, "doNotTrack", { value, configurable: true });
}

beforeEach(() => {
  track.mockClear();
  sessionStorage.clear();
  (window as { umami?: unknown }).umami = { track };
  setDoNotTrack(null);
});

afterEach(() => {
  cleanup();
  delete (window as { umami?: unknown }).umami;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("trackSearch", () => {
  it("sends the words, whether anything was found, and how", () => {
    trackSearch({ words: "  ripple ", found: true, how: "results" });
    expect(track).toHaveBeenCalledExactlyOnceWith("search", { words: "ripple", found: true, how: "results" });
  });
  it("sends a search that found nothing", () => {
    trackSearch({ words: "zzzz", found: false, how: "results" });
    expect(track).toHaveBeenCalledWith("search", { words: "zzzz", found: false, how: "results" });
  });
  it("cuts long words and skips an empty search", () => {
    expect(searchWords("x".repeat(300))).toHaveLength(MAX_SEARCH_WORDS);
    trackSearch({ words: "   ", found: false, how: "typing" });
    expect(track).not.toHaveBeenCalled();
  });
  it("counts the same words once", () => {
    trackSearch({ words: "Ripple", found: false, how: "typing" });
    trackSearch({ words: "ripple", found: false, how: "results" });
    expect(track).toHaveBeenCalledTimes(1);
  });
  it("sends nothing without the script, or with do not track", () => {
    delete (window as { umami?: unknown }).umami;
    trackSearch({ words: "ripple", found: true, how: "results" });
    (window as { umami?: unknown }).umami = { track };
    setDoNotTrack("1");
    trackSearch({ words: "ripple", found: true, how: "results" });
    expect(track).not.toHaveBeenCalled();
  });
  it("does not break when the tracker throws", () => {
    track.mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    expect(() => trackSearch({ words: "ripple", found: true, how: "results" })).not.toThrow();
  });
});

describe("the search box", () => {
  it("records the results page's search once, found or not", () => {
    render(<SearchBox name="Search again" initial="ripple" result="found" />);
    expect(track).toHaveBeenCalledExactlyOnceWith("search", { words: "ripple", found: true, how: "results" });
  });
  it("records a search with no result", () => {
    render(<SearchBox name="Search again" initial="zzzz" result="none" />);
    expect(track).toHaveBeenCalledExactlyOnceWith("search", { words: "zzzz", found: false, how: "results" });
  });
  it.each([
    ["a record: found", { kindWord: "Song", label: "Invented Ripple", href: "/songs/invented-ripple" }, null, { words: "inv", found: true, how: "suggestion" }],
    ["a date: does not say, because it may have no show", null, { words: "July 1978", href: "/shows/1978-07" }, { words: "inv", how: "suggestion" }],
    ["an event: nothing, because the results page records it", { kindWord: "Event", label: "Invented Fest", href: "/search?q=Invented%20Fest" }, null, null],
  ])("records a picked suggestion that is %s", async (_name, item, date, sent) => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ date, items: item ? [item] : [] }))));
    const { getByRole } = render(<SearchBox />);
    const input = getByRole("combobox");
    await act(async () => {
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: "inv" } });
      await vi.advanceTimersByTimeAsync(1_000);
    });
    await act(async () => {
      fireEvent.click(getByRole("option"));
    });
    if (sent) expect(track).toHaveBeenCalledExactlyOnceWith("search", sent);
    else expect(track).not.toHaveBeenCalled();
  });
  it("records nothing for a plain box that has not been used", () => {
    render(<SearchBox />);
    expect(track).not.toHaveBeenCalled();
  });
  it("records one event for a typed text with no suggestion, after a pause, not each keystroke", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ date: null, items: [] }))));
    const { getByRole } = render(<SearchBox />);
    const input = getByRole("combobox");
    for (const text of ["z", "zz", "zzz"]) {
      await act(async () => {
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: text } });
        await vi.advanceTimersByTimeAsync(300);
      });
    }
    expect(track).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SETTLE_MS + 100);
    });
    expect(track).toHaveBeenCalledExactlyOnceWith("search", { words: "zzz", found: false, how: "typing" });
  });
});
