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
/** The cards and months the page's style hides. */
const hiddenRules = () => document.querySelector("style")?.textContent ?? "";
const count = () => screen.getByRole("status").textContent;

describe("a year page's pill row (HSA-594)", () => {
  it("shows the year pill with ‹ › to the years with shows, then the other pills, and every card", () => {
    const bar = page();
    expect(within(bar).getAllByRole("button").map((one) => one.textContent)).toEqual(["1978▾", "Band▾", "Kind of show▾", "Has a recording", "Has a setlist"]);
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
    fireEvent.click(within(bar).getByRole("button", { name: "Clear" }));
    expect(count()).toBe("3 shows");
  });

  it("reads the filter of an old band link", () => {
    page("band=comfort");
    expect(count()).toBe("1 of 3 shows");
    expect(hiddenRules()).toContain('[data-card-group="1978-6"]');
  });

  it("opens the Years panel at the year; another year goes to the shows page with the filters", () => {
    const bar = page("rec=1");
    fireEvent.click(within(bar).getByRole("button", { name: /^1978/ }));
    const panel = screen.getByRole("dialog", { name: "Years" });
    // The bars count every listed show, under the other filters.
    expect(within(panel).getByText("1980: 1 show")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Done" })).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText("To year"), { target: { value: "1980" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Show 1978–1980" }));
    expect(push).toHaveBeenCalledWith("/shows?date=1978--1980&rec=1");
  });

  it("closes the Years panel with Done while the page's year is chosen", () => {
    const bar = page();
    fireEvent.click(within(bar).getByRole("button", { name: /^1978/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Years" })).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it("on a phone, names the Years sheet's button by the shows, or by the years it goes to (HSA-598)", () => {
    window.matchMedia = vi.fn((query: string) => ({ matches: true, media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    try {
      const bar = page();
      fireEvent.click(within(bar).getByRole("button", { name: /^1978/ }));
      const sheet = screen.getByRole("dialog", { name: "Years" });
      expect(within(sheet).getByRole("button", { name: "Show 3 shows" })).toBeTruthy();
      fireEvent.change(within(sheet).getByLabelText("To year"), { target: { value: "1980" } });
      fireEvent.click(within(sheet).getByRole("button", { name: "Show 1978–1980" }));
      expect(push).toHaveBeenCalledWith("/shows?date=1978--1980");
    } finally {
      // @ts-expect-error jsdom has no matchMedia: put it back as it was.
      delete window.matchMedia;
    }
  });
});
