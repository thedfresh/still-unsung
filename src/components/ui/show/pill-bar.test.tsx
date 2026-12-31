import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_LINK_FILTERS, type LinkFilters } from "@/lib/shows/link-filters";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { FilteredCards } from "./filtered-cards";

// The pill row's own behaviour (HSA-593, HSA-598, HSA-672, HSA-674), over the show list's cards:
// the cards are server HTML outside it, so its style says which ones show.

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
const YEARS = [...new Set(FLAGS.map((one) => String(one.year)))];
const GROUPS = YEARS.map((key) => ({ key, ids: FLAGS.filter((one) => String(one.year) === key).map((one) => one.id) }));

let rerenderList = () => {};
/** The row on an address: the server's filters (`links`) and the browser's address agree, as on a real load. */
function list(search = "", links: LinkFilters = NO_LINK_FILTERS, total = FLAGS.length) {
  address = new URLSearchParams(search);
  const base = { flags: packFlags(FLAGS), span: { first: 1978, last: 1984 }, groups: GROUPS, total, links };
  const view = render(<FilteredCards base={base} />);
  rerenderList = () => view.rerender(<FilteredCards base={base} />);
  return screen.getByRole("search", { name: "Find shows" });
}
/** The shows whose cards still show, once the browser has drawn the last change. */
const listed = () => {
  settle();
  const style = [...document.querySelectorAll("style")].map((one) => one.textContent).join("");
  return FLAGS.map((one) => one.id).filter((id) => !style.includes(`[data-show-card="${id}"]`));
};
const here = () => window.location.pathname + window.location.search;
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
  it("lists every show with no filter, with no Clear; Dates comes first", () => {
    const bar = list();
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(count()).toBe("4 shows");
    // HSA-679: Band or player picks a band, so the band groups' button is gone from a plain address.
    expect(within(bar).getAllByRole("button").map(nameOf)).toEqual(["Dates", "Band or player", "Place", "Song", "Kind of show", "Has a setlist", "Has a recording"]);
    expect(within(bar).queryByRole("combobox")).toBeNull();
  });

  it("keeps an old address's band groups in their panel, ticks kinds in theirs; none ticked means all", () => {
    const bar = list("band=comfort");
    expect(listed()).toEqual([2]);
    expect(within(bar).getByRole("button", { name: /^Comfort/ })).toBeTruthy();
    fireEvent.click(within(bar).getByRole("button", { name: /^Comfort/ }));
    const bands = screen.getByRole("dialog", { name: "Band" });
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
    expect(here()).toBe("/shows?band=robert-hunter&band=comfort&kind=interviews&kind=spoken");
    // One link takes every filter off, in place.
    const clear = within(bar).getByRole("link", { name: "Clear all" });
    expect(clear.getAttribute("href")).toBe("/shows");
    fireEvent.click(clear);
    expect(listed()).toEqual([1, 2, 3, 4]);
    expect(within(bar).queryByRole("link", { name: "Clear all" })).toBeNull();
  });

  it("closes a panel on Done, on Escape, on a click outside and on its pill, and gives the focus back to the pill", () => {
    const bar = list();
    const pill = within(bar).getByRole("button", { name: /^Kind of show/ });
    fireEvent.click(pill);
    expect(document.activeElement?.getAttribute("type")).toBe("checkbox");
    fireEvent.click(within(screen.getByRole("dialog", { name: "Kind of show" })).getByRole("button", { name: "Done" }));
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

  it("shows the server's filters by name, each with a link to the list without it, and Clear all (HSA-674)", () => {
    const links: LinkFilters = {
      ...NO_LINK_FILTERS,
      picks: [
        { key: "who", value: "band:comfort", label: "Comfort", found: 1, group: "comfort" },
        { key: "song", value: "tiger-song", label: "Tiger Song", found: 1 },
      ],
    };
    const bar = list("who=band:comfort&song=tiger-song&spoken=only", links, 40);
    expect(listed()).toEqual([4]);
    expect(count()).toBe("1 of 40 shows");
    // HSA-679: each name is in its picker's button, with a link beside it to the list without it.
    expect(within(bar).getByRole("button", { name: /^Song: Tiger Song/ })).toBeTruthy();
    const song = within(bar).getByRole("link", { name: "Remove Song: Tiger Song" });
    expect(song.textContent).toBe("×");
    expect(song.getAttribute("href")).toBe("/shows?who=band%3Acomfort&kind=spoken");
    // In the row's order: the pickers, then the kinds.
    expect([...bar.querySelectorAll("[data-pill]")].map((one) => one.getAttribute("data-pill"))).toEqual(["dates", "who", "who-remove", "place", "song", "song-remove", "kinds"]);
    expect(within(bar).getByRole("link", { name: "Clear all" }).getAttribute("href")).toBe("/shows");
    // A pill keeps the names in the address it writes, and in the address of each name's link.
    fireEvent.click(within(bar).getByRole("button", { name: "Has a setlist" }));
    settle();
    expect(here()).toBe("/shows?who=band%3Acomfort&song=tiger-song&kind=spoken&setlist=1");
    expect(within(bar).getByRole("link", { name: "Remove Band or player: Comfort" }).getAttribute("href")).toBe("/shows?song=tiger-song&kind=spoken&setlist=1");
  });

  it("opens a picker that loads its names with the whole filter, narrows as you type, and keeps a pick that leaves no show (HSA-679)", async () => {
    vi.useRealTimers();
    const names = [
      { value: "tiger-song", label: "Tiger Song", count: 0 },
      { value: "other-song", label: "Other Song", count: 3 },
    ];
    const fetched: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (href: string) => (fetched.push(href), new Response(JSON.stringify(names), { status: 200 }))));
    const links: LinkFilters = { ...NO_LINK_FILTERS, picks: [{ key: "song", value: "tiger-song", label: "Tiger Song", found: 1 }] };
    const bar = list("song=tiger-song&setlist=1", links, 40);
    fireEvent.click(within(bar).getByRole("button", { name: /^Song: Tiger Song/ }));
    const panel = screen.getByRole("dialog", { name: "Song" });
    expect(await within(panel).findByText("No show matches this name and the other filters.")).toBeTruthy();
    expect(fetched).toEqual(["/api/show-picks?song=tiger-song&setlist=1&pick=song"]);
    const box = within(panel).getByRole("combobox");
    // The box takes the focus when the names come, so the list shows with no click.
    expect(document.activeElement).toBe(box);
    expect(within(panel).getAllByRole("option").map((one) => one.textContent)).toEqual(["Tiger Song0", "Other Song3"]);
    fireEvent.change(box, { target: { value: "oth" } });
    expect(within(panel).getAllByRole("option").map((one) => one.textContent)).toEqual(["Other Song3"]);
    vi.unstubAllGlobals();
  });

  it("the search box has the focus as soon as it is on the page, so its list never shows late", async () => {
    vi.useRealTimers();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{ value: "one-rain", label: "One Rain", count: 2 }]), { status: 200 })));
    fireEvent.click(within(list("", NO_LINK_FILTERS, 40)).getByRole("button", { name: "Song" }));
    const panel = screen.getByRole("dialog", { name: "Song" });
    // The observer runs right after the change of the page, before React's later effects.
    const focused = new Promise<boolean>((resolve) => {
      const watch = new MutationObserver(() => {
        const box = panel.querySelector('[role="combobox"]');
        if (!box) return;
        watch.disconnect();
        resolve(document.activeElement === box);
      });
      watch.observe(panel, { childList: true, subtree: true });
    });
    await within(panel).findByRole("combobox");
    expect(await focused).toBe(true);
    vi.unstubAllGlobals();
  });

  it("says nothing false about an old address whose text names several records (HSA-679)", async () => {
    vi.useRealTimers();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{ value: "one-rain", label: "One Rain", count: 2 }]), { status: 200 })));
    const bar = list("song=rain", { ...NO_LINK_FILTERS, picks: [{ key: "song", value: "rain", label: "“rain”", found: 2 }] }, 40);
    fireEvent.click(within(bar).getByRole("button", { name: "Song: “rain”" }));
    const panel = screen.getByRole("dialog", { name: "Song" });
    expect(await within(panel).findByRole("option", { name: /One Rain/ })).toBeTruthy();
    expect(within(panel).queryByText("No show matches this name and the other filters.")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("says in the page that no show passes the filters together, and takes it back (HSA-674)", () => {
    const bar = list("kind=interviews&band=comfort");
    expect(screen.getByText("No show in the archive matches these filters.")).toBeTruthy();
    fireEvent.click(within(bar).getByRole("link", { name: "Clear all" }));
    expect(screen.queryByText("No show in the archive matches these filters.")).toBeNull();
  });

  it("says when the archive does not have a name, and keeps the filter in the row", () => {
    const links: LinkFilters = { ...NO_LINK_FILTERS, date: "soon", picks: [{ key: "song", value: "no such song", label: "“no such song”", found: 0 }] };
    const bar = list("song=no+such+song&date=soon", links);
    expect(screen.getByText("No song in the archive has the title “no such song”.")).toBeTruthy();
    expect(screen.getByText("The list cannot read the date “soon”.")).toBeTruthy();
    expect(within(bar).getByRole("link", { name: "Remove Song: “no such song”" }).getAttribute("href")).toBe("/shows?date=soon");
    expect(within(bar).getByRole("link", { name: "Remove Date: “soon”" }).getAttribute("href")).toBe("/shows?song=no+such+song");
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
    expect(here()).toBe("/shows/1978");
    fireEvent.click(yearButton(dates, 1980));
    expect(listed()).toEqual([1, 2, 3]);
    expect(bar.querySelector('[data-pill="dates"]')?.textContent).toBe("1978–1980");
    settle();
    expect(here()).toBe("/shows/1978-1980");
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
    expect(here()).toBe("/shows?on=05-03");
    typeDate(openDates(bar), "May 1978");
    expect(listed()).toEqual([1, 2]);
    settle();
    expect(here()).toBe("/shows/1978-05");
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
    expect(here()).toBe("/shows/1978");
  });

  it("reads a day of any year from the address, and the × removes the dates and gives the focus back", () => {
    const bar = list("on=05-04");
    expect(listed()).toEqual([4]);
    // The day is the Dates pill's, not a link's chip.
    expect(within(bar).queryByRole("link", { name: /^Remove On/ })).toBeNull();
    fireEvent.click(within(bar).getByRole("button", { name: "Remove May 4" }));
    expect(listed()).toEqual([1, 2, 3, 4]);
    settle();
    expect(document.activeElement).toBe(bar.querySelector('[data-pill="dates"]'));
    expect(here()).toBe("/shows");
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
    fireEvent.click(within(bar).getByRole("button", { name: /^Kind of show/ }));
    const sheet = screen.getByRole("dialog", { name: "Kind of show" });
    expect(sheet.querySelector("[data-grab-bar]")).not.toBeNull();
    expect(within(sheet).getByRole("heading", { name: "Kind of show" })).toBeTruthy();
    expect(document.querySelector("[data-sheet-shade]")).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
    expect(within(sheet).queryByRole("button", { name: "Done" })).toBeNull();
  });

  it("ends with a Show N shows button: the list has already changed, and the button closes the sheet", () => {
    const bar = list();
    const pill = within(bar).getByRole("button", { name: /^Kind of show/ });
    fireEvent.click(pill);
    const sheet = screen.getByRole("dialog", { name: "Kind of show" });
    expect(within(sheet).getByRole("button", { name: "Show 4 shows" })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: /^Interviews/ }));
    expect(listed()).toEqual([3]);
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
