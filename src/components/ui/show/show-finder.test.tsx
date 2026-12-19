import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import type { ShowFlags } from "@/lib/shows/show-filters";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { ShowFinder } from "./show-finder";

let address = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => address }));

afterEach(cleanup);
beforeEach(() => {
  address = new URLSearchParams();
  window.history.replaceState(null, "", "/shows");
});

/** Four invented shows: two concerts, an interview, a reading. */
const FLAGS: ShowFlags[] = [
  { id: 1, year: 1978, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1978, group: "comfort", kind: "other", spoken: false, rec: false, setlist: false },
  { id: 3, year: 1980, group: "robert-hunter", kind: "interview", spoken: false, rec: false, setlist: false },
  { id: 4, year: 1984, group: "robert-hunter", kind: "other", spoken: true, rec: false, setlist: true },
];
const ROWS: ShowRow[] = FLAGS.map((one) => ({ id: one.id, href: `/shows/show-${one.id}`, date: `${one.year}-05-0${one.id}`, time: null, place: `Hall ${one.id}`, kind: null, status: null, dateDoubt: null, band: "A band", theme: "theme-robert-hunter" }));

/** The finder on an address: the server's query and the browser's address agree, as on a real load. */
function finder(query: Partial<ShowListQuery> = {}, search = "") {
  address = new URLSearchParams(search);
  const view = render(<ShowFinder base={{ query: { ...PLAIN_SHOW_LIST, ...query }, rows: ROWS, flags: FLAGS, span: { first: 1978, last: 1984 } }} />);
  rerenderFinder = () => view.rerender(<ShowFinder base={{ query: { ...PLAIN_SHOW_LIST, ...query }, rows: ROWS, flags: FLAGS, span: { first: 1978, last: 1984 } }} />);
  return screen.getByRole("search", { name: "Find shows" });
}
let rerenderFinder = () => {};
const listed = () => [...document.querySelectorAll("[data-show-row]")].map((row) => Number(row.getAttribute("data-show-row")));

describe("ShowFinder (HSA-592)", () => {
  it("lists no show until a filter is set", () => {
    finder();
    expect(listed()).toEqual([]);
    expect(screen.getByText("Choose years, a band or a kind of show to list shows.")).toBeTruthy();
  });

  it("lists a year range, groups it by year, and links one chosen year to its page", () => {
    const form = finder();
    fireEvent.change(within(form).getByLabelText("From"), { target: { value: "1978" } });
    fireEvent.change(within(form).getByLabelText("To"), { target: { value: "1978" } });
    expect(listed()).toEqual([1, 2]);
    expect(window.location.search).toBe("?date=1978--1978");
    expect(within(form).getByRole("link", { name: "Open the 1978 page →" }).getAttribute("href")).toBe("/shows/1978");
    expect(screen.getByRole("link", { name: "Full setlists on the 1978 page →" })).toBeTruthy();
    // The year choices keep their counts under the other filters.
    expect([...within(form).getByLabelText("To").querySelectorAll("option")].map((one) => one.textContent)).toEqual(["Latest", "1978 (2)", "1980 (1)", "1984 (1)"]);
  });

  it("filters by kind: Only lists that kind, Leave out hides it", () => {
    const form = finder();
    fireEvent.change(within(form).getByLabelText("Spoken word"), { target: { value: "only" } });
    expect(listed()).toEqual([4]);
    fireEvent.change(within(form).getByLabelText("Interviews"), { target: { value: "only" } });
    expect(listed()).toEqual([3, 4]);
    fireEvent.change(within(form).getByLabelText("Spoken word"), { target: { value: "out" } });
    expect(listed()).toEqual([3]);
    expect(window.location.search).toBe("?interviews=only&spoken=out");
  });

  it("chips remove their own filter, and Start over clears them all", () => {
    finder({ date: "1978--1984", rec: true }, "date=1978--1984&rec=1");
    expect(listed()).toEqual([1]);
    const chips = screen.getByRole("list", { name: "Active filters" });
    fireEvent.click(within(chips).getByRole("button", { name: /^Remove With a recording/ }));
    expect(listed()).toEqual([1, 2, 3, 4]);
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(listed()).toEqual([]);
  });

  it("keeps its own address changes, however late the router reports them, and follows a link to another address", () => {
    const form = finder();
    fireEvent.change(within(form).getByLabelText("From"), { target: { value: "1980" } });
    fireEvent.change(within(form).getByLabelText("To"), { target: { value: "1980" } });
    expect(listed()).toEqual([3]);
    // The router reports the first write ("1980--1984") late: the finder keeps its newer filter.
    address = new URLSearchParams("date=1980--1984");
    rerenderFinder();
    expect(listed()).toEqual([3]);
    address = new URLSearchParams("date=1980--1980");
    rerenderFinder();
    expect(listed()).toEqual([3]);
    // The site's Shows link: an address the finder did not write clears it.
    address = new URLSearchParams();
    rerenderFinder();
    expect(listed()).toEqual([]);
  });

  it("marks a recording and a show with no setlist on its row", () => {
    finder({ date: "1978--1978" }, "date=1978--1978");
    const first = document.querySelector('[data-show-row="1"]') as HTMLElement;
    const second = document.querySelector('[data-show-row="2"]') as HTMLElement;
    expect(first.querySelector("[data-has-recording]")).not.toBeNull();
    expect(second.textContent).toContain("No setlist");
  });
});
