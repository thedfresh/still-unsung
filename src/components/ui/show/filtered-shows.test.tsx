import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { FilteredShows } from "./filtered-shows";

let address = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => address }));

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
  { id: 1, year: 1978, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1978, group: "comfort", kind: "other", spoken: false, rec: false, setlist: false },
  { id: 3, year: 1980, group: "robert-hunter", kind: "interview", spoken: false, rec: false, setlist: false },
  { id: 4, year: 1984, group: "robert-hunter", kind: "other", spoken: true, rec: false, setlist: true },
];
const ROWS: ShowRow[] = FLAGS.map((one) => ({ id: one.id, href: `/shows/show-${one.id}`, date: `${one.year}-05-0${one.id}`, time: null, place: `Hall ${one.id}`, kind: null, status: null, dateDoubt: null, band: "A band", theme: "theme-robert-hunter" }));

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

describe("the shows page's pill row (HSA-593)", () => {
  it("lists every show with no filter, grouped by year, with no Clear", () => {
    const bar = list();
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(count()).toBe("4 shows");
    expect(screen.getByRole("link", { name: "Full setlists on the 1978 page →" }).getAttribute("href")).toBe("/shows/1978");
    expect(within(bar).getAllByRole("button").map((one) => one.textContent)).toEqual(["Years▾", "Band▾", "Kind of show▾", "Has a recording", "Has a setlist"]);
  });

  it("picks years with the slider; the bars count under the other filters", () => {
    const bar = list();
    fireEvent.click(within(bar).getByRole("button", { name: /^Years/ }));
    const panel = screen.getByRole("dialog", { name: "Years" });
    expect(within(bar).getByRole("button", { name: /^Years/ }).getAttribute("aria-expanded")).toBe("true");
    expect(within(panel).getAllByRole("listitem")).toHaveLength(7);
    fireEvent.change(within(panel).getByLabelText("To year"), { target: { value: "1978" } });
    expect(listed()).toEqual([1, 2]);
    expect(count()).toBe("2 of 4 shows");
    expect(within(bar).getByRole("button", { name: /^1978/ })).toBeTruthy();
    settle();
    expect(window.location.search).toBe("?date=1978--1978");
    // The handles do not cross: From stops at To.
    fireEvent.change(within(panel).getByLabelText("From year"), { target: { value: "1982" } });
    expect(listed()).toEqual([1, 2]);
    // Has a recording narrows the list and the year's bar.
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    expect(within(bar).getByRole("button", { name: "Has a recording" }).getAttribute("aria-pressed")).toBe("true");
    expect(listed()).toEqual([1]);
    expect(within(panel).getByText("1978: 1 show")).toBeTruthy();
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
    // Clear takes every filter off.
    fireEvent.click(within(bar).getByRole("button", { name: "Clear" }));
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(within(bar).queryByRole("button", { name: "Clear" })).toBeNull();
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
    expect(within(bar).getByRole("link", { name: "Clear" }).getAttribute("href")).toBe("/shows");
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

/** The Years panel's track, 620 px wide: with the 10 px handle insets, 100 px a year from 1978 to 1984. */
function yearsTrack(bar: HTMLElement) {
  fireEvent.click(within(bar).getByRole("button", { name: /^Years/ }));
  const panel = screen.getByRole("dialog", { name: "Years" });
  const track = panel.querySelector("[data-year-track]") as HTMLElement;
  track.getBoundingClientRect = () => ({ left: 0, top: 0, right: 620, bottom: 24, width: 620, height: 24, x: 0, y: 0, toJSON: () => ({}) });
  const x = (year: number) => 10 + (year - 1978) * 100;
  return {
    panel,
    down: (year: number) => fireEvent.pointerDown(track, { clientX: x(year), pointerId: 1 }),
    drag: (year: number) => fireEvent.pointerMove(track, { clientX: x(year), pointerId: 1 }),
    up: () => fireEvent.pointerUp(track, { pointerId: 1 }),
  };
}

describe("the Years panel's bars and slider (HSA-598)", () => {
  it("shows each year's count above its bar, with no click or hover", () => {
    const bar = list();
    const { panel } = yearsTrack(bar);
    expect([...panel.querySelectorAll("[data-bar-count]")].map((one) => one.textContent)).toEqual(["2", "1", "1"]);
  });

  it("moves the handle nearer the pointer", () => {
    const bar = list();
    const track = yearsTrack(bar);
    track.down(1983);
    track.up();
    expect(within(bar).getByRole("button", { name: /^1978–1983/ })).toBeTruthy();
    track.down(1979);
    track.drag(1980);
    track.up();
    expect(within(bar).getByRole("button", { name: /^1980–1983/ })).toBeTruthy();
    expect(listed()).toEqual([3]);
  });

  it("does not stick where the handles meet: a drag left widens From, a drag right widens To", () => {
    const bar = list();
    const track = yearsTrack(bar);
    fireEvent.change(within(track.panel).getByLabelText("To year"), { target: { value: "1980" } });
    fireEvent.change(within(track.panel).getByLabelText("From year"), { target: { value: "1980" } });
    expect(listed()).toEqual([3]);
    // Both handles on 1980: the first move decides which one goes.
    track.down(1980);
    track.drag(1978);
    track.up();
    expect(within(bar).getByRole("button", { name: /^1978–1980/ })).toBeTruthy();
    expect(listed()).toEqual([1, 2, 3]);
    fireEvent.change(within(track.panel).getByLabelText("From year"), { target: { value: "1980" } });
    track.down(1980);
    track.drag(1984);
    track.up();
    expect(within(bar).getByRole("button", { name: /^1980–1984/ })).toBeTruthy();
    expect(listed()).toEqual([3, 4]);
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

  it("holds the bars and the slider in the Years sheet", () => {
    const bar = list();
    fireEvent.click(within(bar).getByRole("button", { name: /^Years/ }));
    const sheet = screen.getByRole("dialog", { name: "Years" });
    expect(within(sheet).getByRole("list", { name: "Shows per year" })).toBeTruthy();
    expect(within(sheet).getByLabelText("From year")).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "Show 4 shows" })).toBeTruthy();
  });
});
