import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepPlace, restorePlace, savePlace } from "@/public-server/browser/keep-place";

// Back and Forward keep the reader's place when the browser did not keep the page itself.

const PAGE = `<main><details><summary>Play one</summary></details><p id="a">First words</p><details><summary>Play two</summary></details><p id="b">Second words</p></main>`;
const el = (id: string) => document.getElementById(id)!;
const topOf = (id: string, top: number) => vi.spyOn(el(id), "getBoundingClientRect").mockReturnValue({ top } as DOMRect);
const loadedBy = (type: string) => vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type }] as unknown as PerformanceEntryList);
const scrollBy = vi.fn();

/** Leave the page with the second player open and "Second words" 300 pixels down, then load it afresh. */
function leaveAndLoadAgain() {
  document.querySelectorAll("details")[1].open = true;
  document.elementFromPoint = () => el("b");
  topOf("b", 300);
  savePlace(window);
  document.body.innerHTML = PAGE;
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  scrollBy.mockClear();
  window.scrollBy = scrollBy;
  document.body.innerHTML = PAGE;
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the reader's place on Back and Forward", () => {
  it("opens the players that were open and puts the text in view back where it was", () => {
    leaveAndLoadAgain();
    topOf("b", 1050);
    restorePlace(window);
    expect([...document.querySelectorAll("details")].map((details) => details.open)).toEqual([false, true]);
    expect(scrollBy).toHaveBeenCalledWith({ top: 750, behavior: "instant" });
  });

  it("does not move the page when the browser already has the place", () => {
    leaveAndLoadAgain();
    topOf("b", 300);
    restorePlace(window);
    vi.runAllTimers();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("keeps the place when the page moves while it loads", () => {
    leaveAndLoadAgain();
    topOf("b", 300);
    restorePlace(window);
    topOf("b", 180);
    vi.advanceTimersByTime(60);
    expect(scrollBy).toHaveBeenCalledWith({ top: -120, behavior: "instant" });
  });

  it("stops as soon as the reader moves the page", () => {
    leaveAndLoadAgain();
    topOf("b", 300);
    restorePlace(window);
    window.dispatchEvent(new Event("wheel"));
    topOf("b", 100);
    vi.runAllTimers();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("leaves the browser's position when the page's text changed since", () => {
    leaveAndLoadAgain();
    el("b").textContent = "Other words";
    topOf("b", 1050);
    restorePlace(window);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("saves on the way out, and restores only on Back or Forward", () => {
    document.elementFromPoint = () => el("b");
    loadedBy("navigate");
    keepPlace(window);
    window.dispatchEvent(new Event("pagehide"));
    expect(sessionStorage).toHaveLength(1);
    topOf("b", 900);
    keepPlace(window);
    expect(scrollBy).not.toHaveBeenCalled();
    loadedBy("back_forward");
    keepPlace(window);
    expect(scrollBy).toHaveBeenCalledWith({ top: 900, behavior: "instant" });
  });
});
