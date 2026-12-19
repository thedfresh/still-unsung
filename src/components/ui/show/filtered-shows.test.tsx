import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import type { ShowFlags } from "@/lib/shows/show-filters";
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
  const base = () => ({ query: { ...PLAIN_SHOW_LIST, ...query }, rows: ROWS, flags: FLAGS, span: { first: 1978, last: 1984 } });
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
