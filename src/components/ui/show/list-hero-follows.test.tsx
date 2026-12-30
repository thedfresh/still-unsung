import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BandGroup } from "@/lib/band-group";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { listFilterOf, packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { parseShowListQuery } from "@/lib/validation/show-list";
import { FilteredCards } from "./filtered-cards";
import { FilteredShows } from "./filtered-shows";
import { ShowsHeader } from "./shows-page";

// HSA-670 review: the show list's tinted header follows the pills. The pills change the list and
// the address in the browser; the title, the breadcrumb and the key facts follow the filter's
// dates by the server's own rule (`showListHeading`), on the plain server's list (`FilteredCards`)
// and on Next.js's (`FilteredShows`).

let query = new URLSearchParams();
let path = "/shows";
vi.mock("next/navigation", () => ({
  useSearchParams: () => query,
  usePathname: () => path,
}));

const show = (id: number, year: number, group: BandGroup, ...facts: string[]): ShowFlags => ({
  id,
  year,
  month: 5,
  day: id,
  group,
  kind: "other",
  spoken: false,
  rec: facts.includes("rec"),
  setlist: facts.includes("setlist"),
});

/** Four invented shows in three years. */
const SHOWS = [show(1, 1978, "robert-hunter", "rec", "setlist"), show(2, 1978, "comfort"), show(3, 1980, "robert-hunter", "setlist"), show(4, 1984, "comfort", "rec")];
const SPAN = { first: 1978, last: 1984 };
const GROUPS = [...new Set(SHOWS.map((one) => String(one.year)))].map((key) => ({
  key,
  ids: SHOWS.filter((one) => String(one.year) === key).map((one) => one.id),
}));

/** The header as the server draws it for the address, and the plain server's pill row under it. */
function openCards(at: string, search = "") {
  window.history.replaceState(null, "", `${at}${search ? `?${search}` : ""}`);
  path = at;
  query = new URLSearchParams(search);
  const filter = listFilterOf(at, parseShowListQuery(Object.fromEntries(query)));
  render(
    <>
      <ShowsHeader flags={SHOWS} span={SPAN} filter={filter} />
      <FilteredCards base={{ flags: packFlags(SHOWS), span: SPAN, groups: GROUPS }} />
    </>,
  );
  return screen.getByRole("search", { name: "Find shows" });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const later = () => act(() => vi.runAllTimers());
const hero = () => document.querySelector<HTMLElement>("[data-band-hero]")!;
const title = () => within(hero()).getByRole("heading", { level: 1 }).textContent;
const crumb = () => within(hero()).queryByRole("navigation", { name: "Breadcrumb" })?.textContent ?? null;
/** The key facts as "figure label" pairs, in order. */
const facts = () => [...hero().querySelectorAll("[data-key-facts] > div")].map((item) => `${item.querySelector("dd")!.textContent} ${item.querySelector("dt")!.textContent}`);

describe("the show list's header follows the pills (HSA-670)", () => {
  it("draws the address's period with JavaScript's first frame as the server drew it", () => {
    openCards("/shows/1978");
    expect(title()).toBe("1978");
    expect(crumb()).toBe("Shows›1978");
    expect(facts()).toEqual(["2 Shows", "1 Setlist", "1 With a recording"]);
  });

  it("has the steps ‹ › to the years either side in the header, as drawn, and none in the pill row (HSA-672)", () => {
    const bar = openCards("/shows/1980", "rec=1");
    expect(within(hero()).getByRole("link", { name: "Before: 1978" }).textContent).toBe("‹1978");
    expect(within(hero()).getByRole("link", { name: "After: 1984" }).getAttribute("href")).toBe("/shows/1984?rec=1");
    expect(within(bar).queryAllByRole("link", { name: /^(Before|After)/ })).toEqual([]);
    // A range has no steps.
    cleanup();
    openCards("/shows/1978-1980");
    expect(within(hero()).queryAllByRole("link", { name: /^(Before|After)/ })).toEqual([]);
  });

  it("follows a step ‹ › to the next year, in place, keeping the other filters", () => {
    const bar = openCards("/shows/1978", "rec=1");
    fireEvent.click(within(hero()).getByRole("link", { name: "After: 1980" }));
    expect(title()).toBe("1980");
    expect(crumb()).toBe("Shows›1980");
    expect(facts()).toEqual(["1 Show", "1 Setlist", "0 With a recording"]);
    expect(within(bar).getByRole("button", { name: "Has a recording" }).getAttribute("aria-pressed")).toBe("true");
    later();
    expect(window.location.pathname + window.location.search).toBe("/shows/1980?rec=1");
    expect(document.title).toBe("Shows in 1980 – StillUnsung");
    // The first year has no step before it.
    fireEvent.click(within(hero()).getByRole("link", { name: "Before: 1978" }));
    expect(title()).toBe("1978");
    expect(within(hero()).queryByRole("link", { name: /^Before/ })).toBeNull();
  });

  it("steps a month by one month", () => {
    openCards("/shows/1978-05");
    fireEvent.click(within(hero()).getByRole("link", { name: "After: June 1978" }));
    expect(title()).toBe("June 1978");
    later();
    expect(window.location.pathname).toBe("/shows/1978-06");
  });

  it("follows a year picked at /shows, a range, a day of any year, and the × back to the whole list", () => {
    const bar = openCards("/shows");
    expect(title()).toBe("Shows");
    expect(crumb()).toBeNull();
    expect(facts()).toEqual(["4 Shows", "2 Setlists", "2 With a recording", "1978–1984 Years"]);
    fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
    const dates = screen.getByRole("dialog", { name: "Dates" });
    fireEvent.click(within(dates).getByRole("button", { name: /^1978, / }));
    expect(title()).toBe("1978");
    expect(crumb()).toBe("Shows›1978");
    expect(facts()).toEqual(["2 Shows", "1 Setlist", "1 With a recording"]);
    // A span of years is its own title, with no steps.
    fireEvent.click(within(dates).getByRole("button", { name: /^1980, / }));
    expect(title()).toBe("1978 to 1980");
    expect(facts()).toEqual(["3 Shows", "2 Setlists", "1 With a recording"]);
    expect(within(hero()).queryAllByRole("link", { name: /^(Before|After)/ })).toEqual([]);
    // A day of any year.
    const box = within(dates).getByRole("searchbox", { name: "Type a date" });
    fireEvent.change(box, { target: { value: "May 4" } });
    fireEvent.submit(box);
    expect(title()).toBe("May 4");
    expect(facts()).toEqual(["1 Show", "0 Setlists", "1 With a recording"]);
    later();
    expect(window.location.pathname + window.location.search).toBe("/shows?on=05-04");
    expect(document.title).toBe("Shows on May 4 – StillUnsung");
    fireEvent.click(within(bar).getByRole("button", { name: "Remove May 4" }));
    expect(title()).toBe("Shows");
    expect(crumb()).toBeNull();
    later();
    expect(window.location.pathname).toBe("/shows");
  });

  it("draws a day of any year from the address, as the server does", () => {
    openCards("/shows", "on=05-01");
    expect(title()).toBe("May 1");
    expect(crumb()).toBe("Shows›May 1");
    expect(facts()).toEqual(["1 Show", "1 Setlist", "1 With a recording"]);
  });

  it("follows Clear filters back to Shows and the archive's facts", () => {
    const bar = openCards("/shows/1978", "rec=1");
    fireEvent.click(within(bar).getByRole("link", { name: "Clear filters" }));
    later();
    expect(window.location.pathname).toBe("/shows");
    expect(title()).toBe("Shows");
    expect(crumb()).toBeNull();
    expect(facts()).toEqual(["4 Shows", "2 Setlists", "2 With a recording", "1978–1984 Years"]);
  });

  it("counts by the dates only: the other pills do not change the header yet (HSA-674 names them)", () => {
    const bar = openCards("/shows/1978");
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    expect(title()).toBe("1978");
    expect(facts()).toEqual(["2 Shows", "1 Setlist", "1 With a recording"]);
  });

  it("goes back to what the server drew when the pill row leaves the page", () => {
    openCards("/shows/1978");
    fireEvent.click(within(hero()).getByRole("link", { name: "After: 1980" }));
    expect(title()).toBe("1980");
    cleanup();
    path = "/shows";
    query = new URLSearchParams();
    render(<ShowsHeader flags={SHOWS} span={SPAN} filter={listFilterOf("/shows", parseShowListQuery({}))} />);
    expect(title()).toBe("Shows");
  });
});

describe("Next.js's show list header follows its pills too", () => {
  function openRows(search = "") {
    path = "/shows";
    query = new URLSearchParams(search);
    window.history.replaceState(null, "", `/shows${search ? `?${search}` : ""}`);
    const rows: ShowRow[] = SHOWS.map((one) => ({
      id: one.id,
      href: `/shows/show-${one.id}`,
      date: `${one.year}-05-0${one.id}`,
      time: null,
      place: `Hall ${one.id}`,
      placeHref: null,
      kind: null,
      status: null,
      dateDoubt: null,
      band: "A band",
      theme: "theme-robert-hunter",
    }));
    render(
      <>
        <ShowsHeader flags={SHOWS} span={SPAN} filter={listFilterOf("/shows", parseShowListQuery(Object.fromEntries(query)))} />
        <FilteredShows
          base={{
            query: search ? parseShowListQuery(Object.fromEntries(query)) : PLAIN_SHOW_LIST,
            rows,
            flags: packFlags(SHOWS),
            span: SPAN,
          }}
        />
      </>,
    );
  }

  it("keeps a link's own filters in the address of a step, for a new tab", () => {
    openRows("all=1&song=Tiger+Rose&date=1978");
    const href = new URL(within(hero()).getByRole("link", { name: "After: 1980" }).getAttribute("href")!, "https://example.test");
    expect(href.pathname).toBe("/shows");
    expect(Object.fromEntries(href.searchParams)).toEqual({ all: "1", song: "Tiger Rose", date: "1980" });
  });

  it("follows a year picked in the Dates picker, and a step of the header", () => {
    openRows();
    expect(title()).toBe("Shows");
    const bar = screen.getByRole("search", { name: "Find shows" });
    fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Dates" })).getByRole("button", { name: /^1984, / }));
    expect(title()).toBe("1984");
    expect(crumb()).toBe("Shows›1984");
    expect(facts()).toEqual(["1 Show", "0 Setlists", "1 With a recording"]);
    later();
    expect(document.title).toBe("Shows in 1984 – StillUnsung");
    fireEvent.click(within(hero()).getByRole("link", { name: "Before: 1980" }));
    expect(title()).toBe("1980");
    later();
    expect(window.location.search).toBe("?date=1980");
  });
});
