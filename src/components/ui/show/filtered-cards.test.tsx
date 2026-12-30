import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BandGroup } from "@/lib/band-group";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { FilteredCards, type FilteredCardsBase } from "./filtered-cards";

// The plain shows page's pill row (HSA-608) over server-drawn cards: what it hides, its count, and
// the address it keeps.

let query = new URLSearchParams();
let path = "/shows";
vi.mock("next/navigation", () => ({ useSearchParams: () => query, usePathname: () => path }));

/** An invented show's facts; `facts` holds "rec", "setlist", "interview" or "spoken". Each dated show is on May `id`. */
const show = (id: number, year: number | null, group: BandGroup, ...facts: string[]): ShowFlags => ({
  id,
  year,
  month: year === null ? null : 5,
  day: year === null ? null : id,
  group,
  kind: facts.includes("interview") ? "interview" : "other",
  spoken: facts.includes("spoken"),
  rec: facts.includes("rec"),
  setlist: facts.includes("setlist"),
});

/** Five shows in three years and one with no year. */
const SHOWS = [show(5, null, "robert-hunter", "setlist"), show(1, 1978, "robert-hunter", "rec", "setlist"), show(2, 1978, "comfort"), show(3, 1980, "robert-hunter", "interview"), show(4, 1984, "comfort", "spoken", "rec", "setlist")];
/** The page's sections: one per year, as `ShowTimeline` draws them by year (`String(year)`). */
const YEARS = [...new Set(SHOWS.map((one) => String(one.year)))];
const BASE: FilteredCardsBase = {
  flags: packFlags(SHOWS),
  span: { first: 1978, last: 1984 },
  groups: YEARS.map((key) => ({ key, ids: SHOWS.filter((one) => String(one.year) === key).map((one) => one.id) })),
};

let redraw = () => {};
/** The row at `/shows` (or another path) with a query. The cards are server HTML outside it (HSA-606): its style is what hides them. */
function open(search = "", at = "/shows") {
  window.history.replaceState(null, "", `${at}${search ? `?${search}` : ""}`);
  path = at;
  query = new URLSearchParams(search);
  const view = render(<FilteredCards base={BASE} />);
  redraw = () => view.rerender(<FilteredCards base={BASE} />);
  return screen.getByRole("search", { name: "Find shows" });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The selectors the row's style hides. */
const hidden = () => (document.querySelector("style:not([data-fading])")?.textContent ?? "").replace("{display:none!important}", "").split(",").filter(Boolean);
/** The shows whose cards still show, in the page's order, once the browser has drawn the last change (HSA-618). */
const showing = () => (later(), drawnShows());
const drawnShows = () => SHOWS.map((one) => one.id).filter((id) => !hidden().includes(`[data-show-card="${id}"]`));
const hiddenYears = () => hidden().flatMap((rule) => /data-card-group="([^"]+)"/.exec(rule)?.[1] ?? []);
const later = () => act(() => vi.runAllTimers());
const status = () => screen.getByRole("status").textContent;
const address = () => window.location.pathname + window.location.search;

describe("the plain shows page's pill row (HSA-608)", () => {
  it("shows every card with no filter, and draws no style", () => {
    const bar = open();
    expect(within(bar).getAllByRole("button").map((one) => one.getAttribute("aria-label") ?? one.textContent)).toEqual(["Chart of shows per year", "Band", "Kind of show", "Has a recording", "Has a setlist"]);
    expect(status()).toBe("5 shows");
    expect(document.querySelector("style")).toBeNull();
  });

  it("hides cards and empty years in place for Has a setlist and Has a recording; the address follows", () => {
    const bar = open();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    expect(showing()).toEqual([5, 1, 4]);
    expect(hiddenYears()).toEqual(["1980"]);
    expect(status()).toBe("3 of 5 shows");
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    expect(showing()).toEqual([1, 4]);
    expect(hiddenYears()).toEqual(["null", "1980"]);
    later();
    expect(address()).toBe("/shows?rec=1&setlist=1");
    fireEvent.click(within(bar).getByRole("link", { name: "Clear filters" }));
    later();
    expect(document.querySelector("style")).toBeNull();
    expect(address()).toBe("/shows");
  });

  it("filters by band and by kind of show", () => {
    const bar = open();
    fireEvent.click(within(bar).getByRole("button", { name: /^Band/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Band" })).getByRole("checkbox", { name: /^Comfort/ }));
    expect(showing()).toEqual([2, 4]);
    expect(hiddenYears()).toEqual(["null", "1980"]);
    fireEvent.click(within(bar).getByRole("button", { name: /^Kind of show/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Kind of show" })).getByRole("checkbox", { name: /^Spoken word/ }));
    expect(showing()).toEqual([4]);
    expect(status()).toBe("1 of 5 shows");
    later();
    expect(address()).toBe("/shows?band=comfort&kind=spoken");
  });

  it("filters a span of years in place, with no move to another page", () => {
    const bar = open();
    fireEvent.change(within(bar).getByLabelText("To year"), { target: { value: "1980" } });
    // A show with no year is outside every span.
    expect(showing()).toEqual([1, 2, 3]);
    expect(hiddenYears()).toEqual(["null", "1984"]);
    expect((within(bar).getByLabelText("To year") as HTMLSelectElement).value).toBe("1980");
    later();
    // The address follows as a range path (HSA-631).
    expect(address()).toBe("/shows/1978-1980");
    fireEvent.change(within(bar).getByLabelText("From year"), { target: { value: "1980" } });
    later();
    expect(showing()).toEqual([3]);
    expect(address()).toBe("/shows/1980");
    // A span over every year is no date filter.
    fireEvent.change(within(bar).getByLabelText("From year"), { target: { value: "1978" } });
    fireEvent.change(within(bar).getByLabelText("To year"), { target: { value: "1984" } });
    later();
    expect(address()).toBe("/shows");
  });

  it("chooses a year with a bar of the chart, in place, and the address follows (HSA-631)", () => {
    const bar = open("rec=1");
    fireEvent.click(within(bar).getByRole("button", { name: "Chart of shows per year" }));
    fireEvent.click(screen.getByRole("button", { name: /^1984:/ }));
    expect(showing()).toEqual([4]);
    later();
    expect(address()).toBe("/shows/1984?rec=1");
  });

  it("updates the count at once; the cards follow a frame later, the list fading meanwhile (HSA-618)", () => {
    const bar = open();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    expect(status()).toBe("3 of 5 shows");
    expect(drawnShows()).toEqual([5, 1, 2, 3, 4]);
    const fading = document.querySelector("style[data-fading]")?.textContent ?? "";
    expect(fading).toContain("[data-card-list]{opacity:.5");
    // The fade waits 100 ms, so a fast redraw does not flicker.
    expect(fading).toContain(".1s}");
    act(() => vi.advanceTimersToNextFrame());
    act(() => vi.advanceTimersByTime(1));
    expect(drawnShows()).toEqual([5, 1, 4]);
    expect(document.querySelector("style[data-fading]")).toBeNull();
  });

  it("starts from the address on a reload, as the server drew it", () => {
    open("date=1984--1984&rec=1");
    expect(showing()).toEqual([4]);
    expect(status()).toBe("1 of 5 shows");
  });

  it("reads the Years boxes and the old kind keys of an old address", () => {
    open("from=1980&spoken=only");
    expect(showing()).toEqual([4]);
  });

  it("takes the filter of an address it did not write (Back, the site's Shows link)", () => {
    const bar = open();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    later();
    query = new URLSearchParams("band=comfort");
    redraw();
    expect(showing()).toEqual([2, 4]);
  });
});

describe("a date address is the same list, filtered (HSA-631)", () => {
  it("shows only a year's shows at its path, as the server draws it, and the other filters of the query", () => {
    open("", "/shows/1978");
    expect(showing()).toEqual([1, 2]);
    expect(hiddenYears()).toEqual(["null", "1980", "1984"]);
    expect(status()).toBe("2 of 5 shows");
    cleanup();
    open("setlist=1", "/shows/1978");
    expect(showing()).toEqual([1]);
  });

  it("reads a month, a day and a range from the path", () => {
    open("", "/shows/1978-05");
    expect(showing()).toEqual([1, 2]);
    cleanup();
    open("", "/shows/1978-05-02");
    expect(showing()).toEqual([2]);
    cleanup();
    open("", "/shows/1979-1984");
    expect(showing()).toEqual([3, 4]);
    cleanup();
    open("", "/shows/1978-05-02--1980-05-03");
    expect(showing()).toEqual([2, 3]);
  });

  it("steps ‹ › to the year before and after with shows, in place, keeping the other filters", () => {
    const bar = open("rec=1", "/shows/1980");
    const before = within(bar).getByRole("link", { name: "Before: 1978" });
    expect(before.getAttribute("href")).toBe("/shows/1978?rec=1");
    expect(within(bar).getByRole("link", { name: "After: 1984" }).getAttribute("href")).toBe("/shows/1984?rec=1");
    fireEvent.click(before);
    expect(showing()).toEqual([1]);
    later();
    expect(address()).toBe("/shows/1978?rec=1");
    // The page's title follows the address, as the server's head names it.
    expect(document.title).toBe("Shows in 1978 – StillUnsung");
    expect(within(bar).queryByRole("link", { name: /^Before/ })).toBeNull();
    expect(within(bar).getByRole("link", { name: "After: 1980" })).not.toBeNull();
  });

  it("steps a month by one month, and names it in the Years pill", () => {
    const bar = open("", "/shows/1978-05");
    expect(within(bar).getByRole("group", { name: "Years" }).textContent).toContain("May 1978");
    fireEvent.click(within(bar).getByRole("link", { name: "After: June 1978" }));
    expect(showing()).toEqual([]);
    later();
    expect(address()).toBe("/shows/1978-06");
  });

  it("leaves the period for a span of years, and Clear filters goes to /shows in place", () => {
    const bar = open("band=comfort", "/shows/1978");
    fireEvent.change(within(bar).getByLabelText("To year"), { target: { value: "1980" } });
    expect(showing()).toEqual([2]);
    later();
    expect(address()).toBe("/shows/1978-1980?band=comfort");
    expect(within(bar).queryByRole("link", { name: /^After/ })).toBeNull();
    fireEvent.click(within(bar).getByRole("link", { name: "Clear filters" }));
    later();
    expect(address()).toBe("/shows");
    expect(showing()).toEqual([5, 1, 2, 3, 4]);
    expect(document.title).toBe("Shows – StillUnsung");
  });
});

describe("the address it keeps", () => {
  it("never resets the filter for an address it wrote, a new path included, and adds no history entry", () => {
    const bar = open("", "/shows/1980");
    const entries = window.history.length;
    fireEvent.click(within(bar).getByRole("link", { name: "Before: 1978" }));
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    later();
    expect(address()).toBe("/shows/1978?setlist=1");
    expect(window.history.length).toBe(entries);
    // The router reports the written address late.
    path = window.location.pathname;
    query = new URLSearchParams(window.location.search);
    redraw();
    expect(showing()).toEqual([1]);
    expect(within(bar).getByRole("button", { name: "Has a setlist" }).getAttribute("aria-pressed")).toBe("true");
  });
});
