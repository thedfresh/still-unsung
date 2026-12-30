import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BandGroup } from "@/lib/band-group";
import { ListHero } from "@/components/ui/list/list-hero";
import { showListHeading } from "@/components/ui/list/list-facts";
import { NO_LINK_FILTERS, type LinkFilters } from "@/lib/shows/link-filters";
import { listFilterOf, packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery } from "@/lib/validation/show-list";
import { FilteredCards } from "./filtered-cards";

// HSA-670 review: the show list's tinted header follows the pills. The pills change the list and
// the address in the browser; the title, the breadcrumb and the key facts follow every filter by
// the server's own rule (`showListHeading`; HSA-674).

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
function openCards(at: string, search = "", links: LinkFilters = NO_LINK_FILTERS) {
  window.history.replaceState(null, "", `${at}${search ? `?${search}` : ""}`);
  path = at;
  query = new URLSearchParams(search);
  const filter = listFilterOf(at, parseShowListQuery(Object.fromEntries(query)));
  render(
    <>
      <ListHero heading={showListHeading(SHOWS, filter, links)} />
      <FilteredCards base={{ flags: packFlags(SHOWS), span: SPAN, groups: GROUPS, total: SHOWS.length, links }} />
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
    expect(title()).toBe("Shows in 1980 with a recording");
    expect(crumb()).toBe("Shows›1980, Has a recording");
    expect(facts()).toEqual(["0 Shows", "0 Setlists", "0 With a recording"]);
    expect(within(bar).getByRole("button", { name: "Has a recording" }).getAttribute("aria-pressed")).toBe("true");
    later();
    expect(window.location.pathname + window.location.search).toBe("/shows/1980?rec=1");
    expect(document.title).toBe("Shows in 1980 with a recording – StillUnsung");
    // The first year has no step before it.
    fireEvent.click(within(hero()).getByRole("link", { name: "Before: 1978" }));
    expect(title()).toBe("Shows in 1978 with a recording");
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

  it("follows Clear all back to Shows and the archive's facts", () => {
    const bar = openCards("/shows/1978", "rec=1");
    fireEvent.click(within(bar).getByRole("link", { name: "Clear all" }));
    later();
    expect(window.location.pathname).toBe("/shows");
    expect(title()).toBe("Shows");
    expect(crumb()).toBeNull();
    expect(facts()).toEqual(["4 Shows", "2 Setlists", "2 With a recording", "1978–1984 Years"]);
  });

  it("names every pill, counts under them all, and takes the picked band's colour (HSA-674)", () => {
    const bar = openCards("/shows/1978");
    fireEvent.click(within(bar).getByRole("button", { name: "Has a recording" }));
    expect(title()).toBe("Shows in 1978 with a recording");
    expect(crumb()).toBe("Shows›1978, Has a recording");
    expect(facts()).toEqual(["1 Show", "1 Setlist", "1 With a recording"]);
    cleanup();
    const plain = openCards("/shows");
    fireEvent.click(within(plain).getByRole("button", { name: /^Band/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Band" })).getByRole("checkbox", { name: /^Comfort/ }));
    expect(title()).toBe("Comfort");
    expect(facts()).toEqual(["2 Shows", "0 Setlists", "1 With a recording", "1978–1984 Years"]);
    expect(hero().classList).toContain("band-comfort");
  });

  it("keeps the server's filters in the titles, the breadcrumb, the steps and the address (HSA-674)", () => {
    const links: LinkFilters = {
      ...NO_LINK_FILTERS,
      picks: [
        { key: "who", value: "band:comfort", label: "Comfort", found: 1, group: "comfort" },
        { key: "song", value: "tiger-song", label: "Tiger Song", found: 1 },
      ],
    };
    const bar = openCards("/shows", "who=band:comfort&song=tiger-song", links);
    later();
    expect(title()).toBe("Comfort playing Tiger Song");
    expect(crumb()).toBe("Shows›Comfort, Tiger Song");
    expect(document.title).toBe("Comfort playing Tiger Song – StillUnsung");
    expect(hero().classList).toContain("band-comfort");
    expect(window.location.search).toBe("?who=band:comfort&song=tiger-song");
    fireEvent.click(bar.querySelector('[data-pill="dates"]') as HTMLElement);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Dates" })).getByRole("button", { name: /^1978, / }));
    expect(title()).toBe("Comfort playing Tiger Song in 1978");
    expect(within(hero()).getByRole("link", { name: "After: 1980" }).getAttribute("href")).toBe("/shows/1980?who=band%3Acomfort&song=tiger-song");
    later();
    expect(window.location.pathname + window.location.search).toBe("/shows/1978?who=band%3Acomfort&song=tiger-song");
  });

  it("goes back to what the server drew when the pill row leaves the page", () => {
    openCards("/shows/1978");
    fireEvent.click(within(hero()).getByRole("link", { name: "After: 1980" }));
    expect(title()).toBe("1980");
    cleanup();
    path = "/shows";
    query = new URLSearchParams();
    render(<ListHero heading={showListHeading(SHOWS, listFilterOf("/shows", parseShowListQuery({})))} />);
    expect(title()).toBe("Shows");
  });
});
