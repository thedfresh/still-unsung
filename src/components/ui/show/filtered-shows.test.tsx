import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { FilteredShows } from "./filtered-shows";
import { yearLabelStep } from "./years-pill";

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
/** A year picker's choices and its chosen year. */
const picker = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
const choices = (label: string) => [...picker(label).options].map((one) => one.textContent);
const picked = (label: string) => picker(label).value;

describe("the shows page's pill row (HSA-593)", () => {
  it("lists every show with no filter, grouped by year, with no Clear", () => {
    const bar = list();
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(count()).toBe("4 shows");
    expect(screen.getByRole("link", { name: "Full setlists on the 1978 page →" }).getAttribute("href")).toBe("/shows/1978");
    expect(within(bar).getAllByRole("button").map(nameOf)).toEqual(["Chart of shows per year", "Band", "Kind of show", "Has a recording", "Has a setlist"]);
  });

  it("picks a span with the two year pickers, at once; they list only years with shows, the year alone (HSA-618, HSA-624)", () => {
    const bar = list();
    const years = within(bar).getByRole("group", { name: "Years" });
    expect(years.className).toContain("border-tan");
    expect(choices("From year")).toEqual(["1978", "1980", "1984"]);
    expect([...years.querySelectorAll("[data-year-text]")].map((one) => one.textContent)).toEqual(["1978", "1984"]);
    // The ring shows for keyboard focus only, not after a tap or a click (focus-visible on the select).
    for (const one of years.querySelectorAll("[data-year-text]")) {
      const picker = one.parentElement!.className;
      expect(picker).toContain("has-[select:focus-visible]:outline-2");
      expect(picker).not.toContain("focus-within");
    }
    expect(picked("From year")).toBe("1978");
    expect(picked("To year")).toBe("1984");
    fireEvent.change(within(bar).getByLabelText("To year"), { target: { value: "1978" } });
    expect(listed()).toEqual([1, 2]);
    expect(count()).toBe("2 of 4 shows");
    expect(years.className).toContain("border-gold-darker");
    settle();
    expect(window.location.search).toBe("?date=1978");
    // From never passes To: a later From takes To with it.
    fireEvent.change(within(bar).getByLabelText("From year"), { target: { value: "1984" } });
    expect([picked("From year"), picked("To year")]).toEqual(["1984", "1984"]);
    expect(listed()).toEqual([4]);
    // Has a recording narrows the list and the years' counts.
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    expect(within(bar).getByRole("button", { name: "Has a recording" }).getAttribute("aria-pressed")).toBe("true");
    expect(listed()).toEqual([]);
    expect(choices("To year")).toEqual(["1978", "1980", "1984"]);
    // The whole span is no filter.
    fireEvent.change(within(bar).getByLabelText("From year"), { target: { value: "1978" } });
    expect(years.className).toContain("border-tan");
    expect(listed()).toEqual([1]);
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

/** The year chart's switch, and the chart's bars (buttons). */
const chartButton = (bar: HTMLElement) => within(bar).getByRole("button", { name: "Chart of shows per year" });
const barLinks = () => within(screen.getByRole("list", { name: "Shows per year" })).getAllByRole("button");

describe("the year chart (HSA-618)", () => {
  it("is off when the page opens; the chart button switches it on and off", () => {
    const bar = list();
    expect(chartButton(bar).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("list", { name: "Shows per year" })).toBeNull();
    fireEvent.click(chartButton(bar));
    expect(chartButton(bar).getAttribute("aria-pressed")).toBe("true");
    const chart = screen.getByRole("list", { name: "Shows per year" });
    expect(chartButton(bar).getAttribute("aria-controls")).toBe(chart.parentElement?.id);
    fireEvent.click(chartButton(bar));
    expect(screen.queryByRole("list", { name: "Shows per year" })).toBeNull();
  });

  it("draws a bar per year of the span, a gap for a year with no show; a bar filters to its year in place, as the pickers do", () => {
    const bar = list();
    fireEvent.click(chartButton(bar));
    expect(screen.getByRole("list", { name: "Shows per year" }).querySelectorAll("li")).toHaveLength(7);
    expect(barLinks().map((one) => one.getAttribute("aria-label"))).toEqual(["1978: 2 shows", "1980: 1 show", "1984: 1 show"]);
    fireEvent.click(barLinks()[1]);
    expect([...bar.querySelectorAll("[data-year-text]")].map((one) => one.textContent)).toEqual(["1980", "1980"]);
    // No count drawn on the bars.
    expect(screen.getByRole("list", { name: "Shows per year" }).textContent).toBe("");
  });

  it("spaces the year labels so they never overlap: every five years for Hunter's span, more for a longer one", () => {
    expect([yearLabelStep(7), yearLabelStep(59), yearLabelStep(61), yearLabelStep(330)]).toEqual([5, 5, 10, 50]);
  });

  it("colours the chosen span dark gold, the rest tan; the bars count and link under the other filters", () => {
    const bar = list();
    fireEvent.click(chartButton(bar));
    fireEvent.change(within(bar).getByLabelText("From year"), { target: { value: "1980" } });
    const fills = () => barLinks().map((one) => (one.firstElementChild?.className.includes("bg-gold-darker") ? "gold" : "tan"));
    expect(fills()).toEqual(["tan", "gold", "gold"]);
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    expect(barLinks().map((one) => one.getAttribute("aria-label"))).toEqual(["1978: 1 show", "1980: 0 shows", "1984: 0 shows"]);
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
