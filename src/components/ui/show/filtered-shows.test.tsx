import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { FilteredShows } from "./filtered-shows";

let address = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => address, usePathname: () => "/shows" }));

beforeEach(() => {
  vi.useFakeTimers();
  address = new URLSearchParams();
  window.history.replaceState(null, "", "/shows");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Four invented shows: two concerts, an interview, a reading. */
const FLAGS: ShowFlags[] = [
  { id: 1, year: 1978, month: 5, day: 1, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1978, month: 5, day: 2, group: "comfort", kind: "other", spoken: false, rec: false, setlist: false },
  { id: 3, year: 1980, month: 5, day: 3, group: "robert-hunter", kind: "interview", spoken: false, rec: false, setlist: false },
  { id: 4, year: 1984, month: 5, day: 4, group: "robert-hunter", kind: "other", spoken: true, rec: false, setlist: true },
];
const ROWS: ShowRow[] = FLAGS.map((one) => ({ id: one.id, href: `/shows/show-${one.id}`, date: `${one.year}-05-0${one.id}`, time: null, place: `Hall ${one.id}`, placeHref: null, kind: null, status: null, dateDoubt: null, band: "A band", theme: "theme-robert-hunter" }));

let rerenderList = () => {};
/** The list on an address: the server's query and the browser's address agree, as on a real load. */
function list(query: Partial<ShowListQuery> = {}, search = "") {
  address = new URLSearchParams(search);
  const base = () => ({ query: { ...PLAIN_SHOW_LIST, ...query }, rows: ROWS, flags: packFlags(FLAGS), span: { first: 1978, last: 1984 } });
  const view = render(<FilteredShows base={base()} />);
  rerenderList = () => view.rerender(<FilteredShows base={base()} />);
  return screen.getByRole("search", { name: "Find shows" });
}
const listed = () => [...document.querySelectorAll("[data-show-row]")].map((row) => Number(row.getAttribute("data-show-row")));
const count = () => screen.getByRole("status").textContent;
/** Let the address catch up with the pills. */
const settle = () => act(() => vi.runAllTimers());
/** A button's accessible name: its label, else its words. */
const nameOf = (button: HTMLElement) => button.getAttribute("aria-label") ?? button.textContent;
/** Open the Dates picker from its pill. */
function openDates(bar: HTMLElement): HTMLElement {
  fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
  return screen.getByRole("dialog", { name: "Dates" });
}
/** A year of the picker's grid. */
const yearButton = (dates: HTMLElement, year: number) => within(dates).getByRole("button", { name: new RegExp(`^${year}, `) });
/** Type a date in the picker's box and press Enter. */
function typeDate(dates: HTMLElement, text: string) {
  const box = within(dates).getByRole("searchbox", { name: "Type a date" });
  fireEvent.change(box, { target: { value: text } });
  fireEvent.submit(box);
}

describe("the shows page's pill row (HSA-593)", () => {
  it("lists every show with no filter, grouped by year, with no Clear; Dates comes first, with no chart", () => {
    const bar = list();
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(count()).toBe("4 shows");
    expect(screen.getByRole("link", { name: "Full setlists on the 1978 page →" }).getAttribute("href")).toBe("/shows/1978");
    expect(within(bar).getAllByRole("button").map(nameOf)).toEqual(["Dates", "Band", "Kind of show", "Has a recording", "Has a setlist"]);
    expect(within(bar).queryByRole("combobox")).toBeNull();
  });

  it("ticks bands and kinds in their panels; none ticked means all", () => {
    const bar = list();
    fireEvent.click(within(bar).getByRole("button", { name: /^Band/ }));
    const bands = screen.getByRole("dialog", { name: "Band" });
    fireEvent.click(within(bands).getByRole("checkbox", { name: /^Comfort/ }));
    expect(listed()).toEqual([2]);
    expect(within(bar).getByRole("button", { name: /^Comfort/ })).toBeTruthy();
    fireEvent.click(within(bands).getByRole("checkbox", { name: /^Solo/ }));
    expect(within(bar).getByRole("button", { name: /^2 bands/ })).toBeTruthy();
    expect(listed()).toEqual([1, 2, 3, 4]);
    // One panel at a time: opening Kind of show closes Band.
    fireEvent.click(within(bar).getByRole("button", { name: /^Kind of show/ }));
    expect(screen.queryByRole("dialog", { name: "Band" })).toBeNull();
    const kinds = screen.getByRole("dialog", { name: "Kind of show" });
    expect(within(kinds).getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["Concerts2", "Studio sessions0", "Interviews1", "Spoken word1"]);
    fireEvent.click(within(kinds).getByRole("checkbox", { name: /^Interviews/ }));
    fireEvent.click(within(kinds).getByRole("checkbox", { name: /^Spoken word/ }));
    expect(listed()).toEqual([3, 4]);
    expect(within(bar).getByRole("button", { name: /^2 kinds/ })).toBeTruthy();
    settle();
    expect(window.location.search).toBe("?band=robert-hunter&band=comfort&kind=interviews&kind=spoken");
    // One link takes every filter off, in place.
    const clear = within(bar).getByRole("link", { name: "Clear filters" });
    expect(clear.getAttribute("href")).toBe("/shows");
    fireEvent.click(clear);
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(within(bar).queryByRole("link", { name: "Clear filters" })).toBeNull();
  });

  it("closes a panel on Done, on Escape, on a click outside and on its pill, and gives the focus back to the pill", () => {
    const bar = list();
    const pill = within(bar).getByRole("button", { name: /^Band/ });
    fireEvent.click(pill);
    expect(document.activeElement?.getAttribute("type")).toBe("checkbox");
    fireEvent.click(within(screen.getByRole("dialog", { name: "Band" })).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(pill);
    fireEvent.click(pill);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(pill);
    fireEvent.click(pill);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(pill);
    fireEvent.click(pill);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("reads the old kind address, and shows a link's filter as a chip beside Clear", () => {
    const bar = list({ place: "Testville", kind: ["spoken"] }, "place=Testville&spoken=only");
    expect(listed()).toEqual([4]);
    expect(within(bar).getByRole("link", { name: "Remove Place: Testville" }).getAttribute("href")).toBe("/shows?kind=spoken");
    expect(within(bar).getByRole("link", { name: "Clear filters" }).getAttribute("href")).toBe("/shows");
  });

  it("keeps its own address changes, however late the router reports them, and follows a link to another address", () => {
    const bar = list();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    settle();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    settle();
    expect(listed()).toEqual([1]);
    // The router reports the first write late: the list keeps its newer filter.
    address = new URLSearchParams("setlist=1");
    rerenderList();
    expect(listed()).toEqual([1]);
    address = new URLSearchParams("rec=1&setlist=1");
    rerenderList();
    expect(listed()).toEqual([1]);
    // The site's Shows link: an address the list did not write clears it.
    address = new URLSearchParams();
    rerenderList();
    expect(listed()).toEqual([1, 2, 3, 4]);
  });

  it("marks a recording and a show with no setlist on its row", () => {
    list();
    const first = document.querySelector('[data-show-row="1"]') as HTMLElement;
    const second = document.querySelector('[data-show-row="2"]') as HTMLElement;
    expect(first.querySelector("[data-has-recording]")).not.toBeNull();
    expect(second.textContent).toContain("No setlist");
  });
});

describe("the Dates picker (HSA-672)", () => {
  it("opens with the box first, and the years with shows by decade, each with its count", () => {
    const bar = list();
    const dates = openDates(bar);
    expect(document.activeElement).toBe(within(dates).getByRole("searchbox", { name: "Type a date" }));
    expect(within(dates).getAllByRole("group").map((one) => one.textContent?.slice(0, 5))).toEqual(["1970s", "1980s"]);
    expect(within(dates).getAllByRole("button", { pressed: false }).map(nameOf)).toEqual(["1978, 2 shows", "1980, 1 show", "1984, 1 show"]);
  });

  it("picks one year, then a second for a range, in place; the same year clears it; the address follows", () => {
    const bar = list();
    const dates = openDates(bar);
    fireEvent.click(yearButton(dates, 1978));
    expect(listed()).toEqual([1, 2]);
    expect(count()).toBe("2 of 4 shows");
    expect(yearButton(dates, 1978).getAttribute("aria-pressed")).toBe("true");
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("1978");
    settle();
    expect(window.location.search).toBe("?date=1978");
    fireEvent.click(yearButton(dates, 1980));
    expect(listed()).toEqual([1, 2, 3]);
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("1978–1980");
    settle();
    expect(window.location.search).toBe("?date=1978-1980");
    // A new click starts again with one year; the same year again clears the dates.
    fireEvent.click(yearButton(dates, 1984));
    expect(listed()).toEqual([4]);
    fireEvent.click(yearButton(dates, 1984));
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("Dates");
  });

  it("cannot pick a year with none of the other filters' shows, unless it is the one chosen", () => {
    const bar = list();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    const dates = openDates(bar);
    expect((yearButton(dates, 1978) as HTMLButtonElement).disabled).toBe(false);
    expect((yearButton(dates, 1980) as HTMLButtonElement).disabled).toBe(true);
    expect(nameOf(yearButton(dates, 1980))).toBe("1980, 0 shows");
  });

  it("reads a typed month, day and day of any year; Enter applies it and closes the picker", () => {
    const bar = list();
    typeDate(openDates(bar), "May 2, 1978");
    expect(listed()).toEqual([2]);
    expect(screen.queryByRole("dialog")).toBeNull();
    typeDate(openDates(bar), "May 3");
    expect(listed()).toEqual([3]);
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("May 3");
    settle();
    expect(window.location.search).toBe("?on=05-03");
    typeDate(openDates(bar), "May 1978");
    expect(listed()).toEqual([1, 2]);
    settle();
    expect(window.location.search).toBe("?date=1978-05");
  });

  it("says why when it cannot read the text, or no show is on the date, and keeps the filter", () => {
    const bar = list();
    const dates = openDates(bar);
    typeDate(dates, "Box of Rain");
    expect(within(dates).getByText(/^Type a year, a month or a day/)).toBeTruthy();
    typeDate(dates, "April 1966");
    expect(within(dates).getByText("This list has no show in April 1966.")).toBeTruthy();
    typeDate(dates, "1979");
    expect(within(dates).getByText("This list has no show in 1979.")).toBeTruthy();
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(screen.getByRole("dialog", { name: "Dates" })).toBeTruthy();
    // 1966 and 1979 have no show, so there is no year to offer.
    expect(within(dates).queryByRole("button", { name: /^See all of/ })).toBeNull();
  });

  it("offers the year of a month or a day with no show, and picks it in place", () => {
    const bar = list();
    const dates = openDates(bar);
    typeDate(dates, "January 1, 1978");
    expect(within(dates).getByText(/^This list has no show on January 1, 1978\./)).toBeTruthy();
    fireEvent.click(within(dates).getByRole("button", { name: "See all of 1978" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(listed()).toEqual([1, 2]);
    settle();
    expect(window.location.search).toBe("?date=1978");
  });

  it("reads a day of any year from the address, and the × removes the dates and gives the focus back", () => {
    const bar = list({ on: "05-04" }, "on=05-04");
    expect(listed()).toEqual([4]);
    // The day is the Dates pill's, not a link's chip.
    expect(within(bar).queryByRole("link", { name: /^Remove On/ })).toBeNull();
    fireEvent.click(within(bar).getByRole("button", { name: "Remove May 4" }));
    expect(listed()).toEqual([1, 2, 3, 4]);
    settle();
    expect(document.activeElement).toBe(bar.querySelector('[data-pill="dates"]'));
    expect(window.location.search).toBe("");
  });
});

describe("the pill row on a phone (HSA-598)", () => {
  beforeEach(() => {
    window.matchMedia = vi.fn((query: string) => ({ matches: true, media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  });
  afterEach(() => {
    // @ts-expect-error jsdom has no matchMedia: put it back as it was.
    delete window.matchMedia;
  });

  it("opens a pill's panel as a bottom sheet over a dimmed page, with a grab bar and the filter's name", () => {
    const bar = list();
    fireEvent.click(within(bar).getByRole("button", { name: /^Band/ }));
    const sheet = screen.getByRole("dialog", { name: "Band" });
    expect(sheet.querySelector("[data-grab-bar]")).not.toBeNull();
    expect(within(sheet).getByRole("heading", { name: "Band" })).toBeTruthy();
    expect(document.querySelector("[data-sheet-shade]")).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
    expect(within(sheet).queryByRole("button", { name: "Done" })).toBeNull();
  });

  it("ends with a Show N shows button: the list has already changed, and the button closes the sheet", () => {
    const bar = list();
    const pill = within(bar).getByRole("button", { name: /^Band/ });
    fireEvent.click(pill);
    const sheet = screen.getByRole("dialog", { name: "Band" });
    expect(within(sheet).getByRole("button", { name: "Show 4 shows" })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: /^Comfort/ }));
    expect(listed()).toEqual([2]);
    fireEvent.click(within(sheet).getByRole("button", { name: "Show 1 show" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(pill);
    expect(document.body.style.overflow).toBe("");
  });

  it("opens the Dates picker as a bottom sheet too", () => {
    const bar = list();
    const sheet = openDates(bar);
    expect(sheet.querySelector("[data-grab-bar]")).not.toBeNull();
    expect(document.querySelector("[data-sheet-shade]")).not.toBeNull();
    fireEvent.click(yearButton(sheet, 1980));
    fireEvent.click(within(sheet).getByRole("button", { name: "Show 1 show" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on Escape and on the dimmed page, and gives the focus back to the pill", () => {
    const bar = list();
    const pill = within(bar).getByRole("button", { name: /^Kind of show/ });
    fireEvent.click(pill);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(pill);
    fireEvent.click(pill);
    fireEvent.click(document.querySelector("[data-sheet-shade]") as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(pill);
  });
});
