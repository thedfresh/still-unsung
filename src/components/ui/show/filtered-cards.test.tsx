import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BandGroup } from "@/lib/band-group";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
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
/** The page's sections: one per year, as `ShowLineList` keys them (`String(year)`). */
const YEARS = [...new Set(SHOWS.map((one) => String(one.year)))];
const BASE: FilteredCardsBase = {
  flags: packFlags(SHOWS),
  span: { first: 1978, last: 1984 },
  groups: YEARS.map((key) => ({ key, ids: SHOWS.filter((one) => String(one.year) === key).map((one) => one.id) })),
  total: SHOWS.length,
  links: NO_LINK_FILTERS,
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
/** Click a year of the Dates picker, opening it first when it is closed. */
function pickYear(bar: HTMLElement, year: number) {
  if (!screen.queryByRole("dialog", { name: "Dates" })) fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
  fireEvent.click(within(screen.getByRole("dialog", { name: "Dates" })).getByRole("button", { name: new RegExp(`^${year}, `) }));
}

describe("the plain shows page's pill row (HSA-608)", () => {
  it("shows every card with no filter, and draws no style", () => {
    const bar = open();
    expect(within(bar).getAllByRole("button").map((one) => one.getAttribute("aria-label") ?? one.textContent)).toEqual(["Dates", "Band", "Kind of show", "Has a setlist", "Has a recording"]);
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
    fireEvent.click(within(bar).getByRole("link", { name: "Clear all" }));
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

  it("filters a year and a span of years in place, with no move to another page; the address is the date address (HSA-631, HSA-672)", () => {
    const bar = open();
    pickYear(bar, 1980);
    later();
    expect(showing()).toEqual([3]);
    expect(address()).toBe("/shows/1980");
    pickYear(bar, 1978);
    // A show with no year is outside every span.
    expect(showing()).toEqual([1, 2, 3]);
    expect(hiddenYears()).toEqual(["null", "1984"]);
    later();
    expect(address()).toBe("/shows/1978-1980");
  });

  it("filters a typed month, day and day of any year in place, and the address follows", () => {
    const bar = open("rec=1");
    const type = (text: string) => {
      fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
      const box = within(screen.getByRole("dialog", { name: "Dates" })).getByRole("searchbox", { name: "Type a date" });
      fireEvent.change(box, { target: { value: text } });
      fireEvent.submit(box);
      later();
    };
    type("May 1984");
    expect(showing()).toEqual([4]);
    expect(address()).toBe("/shows/1984-05?rec=1");
    type("May 1");
    expect(showing()).toEqual([1]);
    expect(address()).toBe("/shows?on=05-01&rec=1");
    type("5/4/1984");
    expect(address()).toBe("/shows/1984-05-04?rec=1");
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

  it("names the path's period in the Dates pill; the steps are the header's, not the row's (HSA-672)", () => {
    const bar = open("", "/shows/1978-05");
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("May 1978");
    expect(within(bar).queryAllByRole("link", { name: /^(Before|After)/ })).toEqual([]);
    // The page's title follows the address, as the server's head names it.
    pickYear(bar, 1980);
    later();
    expect(document.title).toBe("Shows in 1980 – StillUnsung");
  });

  it("leaves the period for a span of years, and Clear all goes to /shows in place", () => {
    const bar = open("band=comfort", "/shows/1978");
    // 1980 has no Comfort show: the picker refuses it.
    pickYear(bar, 1980);
    expect(showing()).toEqual([2]);
    pickYear(bar, 1984);
    expect(showing()).toEqual([2, 4]);
    later();
    expect(address()).toBe("/shows/1978-1984?band=comfort");
    fireEvent.click(within(bar).getByRole("link", { name: "Clear all" }));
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
    pickYear(bar, 1980);
    pickYear(bar, 1978);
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
