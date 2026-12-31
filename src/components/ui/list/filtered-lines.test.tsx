import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
import { bandBar } from "@/lib/shows/record-bars";
import { FilteredLines } from "./filtered-lines";

// The Dates picker on a band page's "Full setlists" tab (HSA-672): the same picker as Shows, with
// the filter in the page's own address (HSA-676). Invented shows.

vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/bands/invented-band?view=setlists");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Four invented shows of one band: two on May 12, in 1978 and 1980. */
const show = (id: number, year: number, month: number, day: number): ShowFlags => ({ id, year, month, day, group: "ad-hoc", kind: "other", spoken: false, rec: false, setlist: true });
const SHOWS = [show(1, 1978, 5, 12), show(2, 1978, 6, 1), show(3, 1980, 5, 12), show(4, 1981, 7, 4)];
const BAR = bandBar({ slug: "invented-band", totalShows: 6 }, "setlists")!;
const GROUPS = ["1978", "1980", "1981"].map((key) => ({ key, ids: SHOWS.filter((one) => String(one.year) === key).map((one) => one.id) }));

/** The shows the row's style hides, once the browser has drawn the last change. */
function hiddenShows(): number[] {
  act(() => vi.runAllTimers());
  const style = document.querySelector("style:not([data-fading])")?.textContent ?? "";
  return SHOWS.map((one) => one.id).filter((id) => style.includes(`[data-show-card="${id}"]`));
}

describe("the Full setlists tab's Dates picker (HSA-672)", () => {
  it("has the Dates pill and no year pickers or chart; it filters in place and keeps the filter in the address, with the tab", () => {
    render(<FilteredLines packed={packFlags(SHOWS)} span={{ first: 1978, last: 1981 }} total={4} groups={GROUPS} bar={BAR} links={NO_LINK_FILTERS} />);
    const bar = screen.getByRole("search", { name: "Find shows" });
    expect(within(bar).queryByRole("combobox")).toBeNull();
    expect(within(bar).queryByRole("button", { name: /chart/i })).toBeNull();
    fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
    const dates = screen.getByRole("dialog", { name: "Dates" });
    fireEvent.click(within(dates).getByRole("button", { name: /^1978, / }));
    expect(hiddenShows()).toEqual([3, 4]);
    fireEvent.click(within(dates).getByRole("button", { name: /^1980, / }));
    expect(hiddenShows()).toEqual([4]);
    const box = within(dates).getByRole("searchbox", { name: "Type a date" });
    fireEvent.change(box, { target: { value: "May 12" } });
    fireEvent.submit(box);
    expect(hiddenShows()).toEqual([2, 4]);
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("May 12");
    expect(window.location.pathname + window.location.search).toBe("/bands/invented-band?on=05-12&view=setlists");
  });

  it("starts from the address, so a filter stays when a pick loads the page", () => {
    window.history.replaceState(null, "", "/bands/invented-band?date=1980&view=setlists");
    render(<FilteredLines packed={packFlags(SHOWS)} span={{ first: 1978, last: 1981 }} total={4} groups={GROUPS} bar={BAR} links={NO_LINK_FILTERS} />);
    expect(hiddenShows()).toEqual([1, 2, 4]);
  });
});
