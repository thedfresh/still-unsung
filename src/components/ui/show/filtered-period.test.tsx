import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { FilteredPeriod, type FilteredPeriodBase } from "./filtered-period";

let address = new URLSearchParams();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useSearchParams: () => address, useRouter: () => ({ push }) }));

beforeEach(() => {
  vi.useFakeTimers();
  push.mockReset();
  address = new URLSearchParams();
  window.history.replaceState(null, "", "/shows/1978");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Three invented shows in 1978 (two in May, one in June) and one in 1980. */
const EVERY: ShowFlags[] = [
  { id: 1, year: 1978, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1978, group: "comfort", kind: "other", spoken: false, rec: false, setlist: false },
  { id: 3, year: 1978, group: "robert-hunter", kind: "interview", spoken: false, rec: false, setlist: true },
  { id: 4, year: 1980, group: "comfort", kind: "other", spoken: false, rec: true, setlist: true },
];

const BASE: FilteredPeriodBase = {
  path: "/shows/1978",
  words: "1978",
  year: 1978,
  before: { path: "/shows/1975", words: "1975" },
  after: { path: "/shows/1980", words: "1980" },
  flags: packFlags(EVERY.slice(0, 3)),
  every: packFlags(EVERY),
  span: { first: 1975, last: 1980 },
  groups: [
    { key: "1978-5", ids: [1, 2] },
    { key: "1978-6", ids: [3] },
  ],
};

/** The page on an address: the pill row, then its cards as the server draws them, outside the row (HSA-606). */
function page(search = "") {
  address = new URLSearchParams(search);
  render(
    <>
      <FilteredPeriod base={BASE} />
      {BASE.groups.map((group) => (
        <section key={group.key} data-card-group={group.key}>
          {group.ids.map((id) => (
            <article key={id} data-show-card={id} />
          ))}
        </section>
      ))}
    </>,
  );
  return screen.getByRole("search", { name: "Find shows" });
}
/** The cards and months the page's style hides, once the browser has drawn the last change (HSA-618). */
const hiddenRules = () => {
  act(() => vi.runAllTimers());
  return document.querySelector("style:not([data-fading])")?.textContent ?? "";
};
const count = () => screen.getByRole("status").textContent;

describe("a year page's pill row (HSA-594)", () => {
  it("shows the year pill with ‹ › to the years with shows, then the other pills, and every card", () => {
    const bar = page();
    // Both pickers read the year; the year is not said a second time.
    expect([(within(bar).getByLabelText("From year") as HTMLSelectElement).value, (within(bar).getByLabelText("To year") as HTMLSelectElement).value]).toEqual(["1978", "1978"]);
    const years = within(bar).getByRole("group", { name: "Years" });
    expect([...years.querySelectorAll("[data-year-text]")].map((one) => one.textContent)).toEqual(["1978", "1978"]);
    expect(years.querySelectorAll("svg[aria-hidden=true]")).toHaveLength(3);
    expect(within(bar).getAllByRole("button").map((one) => one.getAttribute("aria-label") ?? one.textContent)).toEqual(["Chart of shows per year", "Band", "Kind of show", "Has a recording", "Has a setlist"]);
    expect(within(bar).getByRole("link", { name: "Before: 1975" }).getAttribute("href")).toBe("/shows/1975");
    expect(within(bar).getByRole("link", { name: "After: 1980" }).getAttribute("href")).toBe("/shows/1980");
    expect(count()).toBe("3 shows");
    expect(document.querySelector("style")).toBeNull();
  });

  it("hides the cards that do not pass at once, and a month left with no card; the address and the steps keep the filter", () => {
    const bar = page();
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    expect(count()).toBe("2 of 3 shows");
    expect(hiddenRules()).toBe('[data-show-card="2"]{display:none}');
    fireEvent.click(within(bar).getByRole("button", { name: /^Band/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Band" })).getByRole("checkbox", { name: /^Comfort/ }));
    expect(count()).toBe("No show matches.");
    expect(hiddenRules()).toContain('[data-card-group="1978-5"]');
    expect(hiddenRules()).toContain('[data-card-group="1978-6"]');
    act(() => vi.runAllTimers());
    expect(window.location.pathname + window.location.search).toBe("/shows/1978?band=comfort&setlist=1");
    expect(within(bar).getByRole("link", { name: "After: 1980" }).getAttribute("href")).toBe("/shows/1980?band=comfort&setlist=1");
    fireEvent.click(within(bar).getByRole("link", { name: "Clear filters" }));
    expect(count()).toBe("3 shows");
  });

  it("reads the filter of an old band link", () => {
    page("band=comfort");
    expect(count()).toBe("1 of 3 shows");
    expect(hiddenRules()).toContain('[data-card-group="1978-6"]');
  });

  it("starts both year pickers at the page's year, listing every listed show's years; a new span goes to the shows page with the filters (HSA-618)", () => {
    const bar = page("rec=1");
    const from = within(bar).getByLabelText("From year") as HTMLSelectElement;
    const to = within(bar).getByLabelText("To year") as HTMLSelectElement;
    expect([from.value, to.value]).toEqual(["1978", "1978"]);
    // The counts are under the other filters.
    expect([...to.options].map((one) => one.textContent)).toEqual(["1978", "1980"]);
    fireEvent.change(to, { target: { value: "1980" } });
    expect(push).toHaveBeenCalledWith("/shows?date=1978--1980&rec=1");
  });

  it("opens the year chart over every listed show; the page's year is the chosen span; a bar chooses its year as the pickers do", () => {
    const bar = page();
    fireEvent.click(within(bar).getByRole("button", { name: "Chart of shows per year" }));
    const bars = within(screen.getByRole("list", { name: "Shows per year" })).getAllByRole("button");
    expect(bars.map((one) => [one.getAttribute("aria-label"), one.firstElementChild?.className.includes("bg-gold-darker")])).toEqual([
      ["1978: 3 shows", true],
      ["1980: 1 show", false],
    ]);
    fireEvent.click(bars[1]);
    expect(push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/shows\?date=1980/));
  });
});
