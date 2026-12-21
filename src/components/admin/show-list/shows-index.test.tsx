import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gridTemplate } from "@/components/admin/index/index-grid";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import { stubIndexRead } from "@/components/admin/index/stub-index-read";
import { SHOW_COLUMNS, ShowsIndex, yearChoices } from "./shows-index";

// HSA-439, HSA-404, HSA-502, HSA-530 and HSA-548: the full-width Shows index. One grid of every
// show with one template, the filter chips and the count. The search, the chips and the column
// headings filter and sort the grid in the browser, with no new read; the address keeps them. The
// row last opened is scrolled to. What each chip keeps agrees with the server's filters
// (tests/db/admin-indexes.test.ts, tests/db/admin-list-filters.test.ts). Invented data only. The
// list read is the real hook on a stubbed global fetch, so a test sees the address it asks for.

const replace = vi.fn();
const push = vi.fn();
const fetchMock = vi.fn();
const scrolled: string[] = [];
let address = "q=1980";
let data: ShowListPaneData | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/shows",
  useSearchParams: () => new URLSearchParams(address),
  useRouter: () => ({ replace, push, refresh: () => {} }),
}));
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />, useLinkStatus: () => ({ pending: false }) }));

/** A show of 1980 at the Test Hall: the row and what the grid reads. */
const row = (id: number, date: string, over: object = {}, grid: object = {}) => {
  const [year, month, day] = date.split("-").map(Number);
  return {
    id,
    date,
    time: null,
    placeName: "Test Hall",
    band: null,
    showType: "Concert",
    setCount: 2,
    segmentCount: 9,
    placeId: null,
    bandId: null,
    theme: "band-ad-hoc",
    words: { done: 0, of: 9 },
    citations: 0,
    tags: [],
    publicHref: null,
    ...over,
    grid: {
      order: id,
      minutes: null,
      changed: id,
      when: { year, month: month ?? null, day: day ?? null },
      years: [year],
      group: "ad-hoc",
      status: "TOOK_PLACE",
      hidden: false,
      wordsNotDone: false,
      noSource: false,
      names: ["Test Hall"],
      ...grid,
    },
  };
};

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
  stubIndexRead(fetchMock, () => data, scrolled);
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  address = "q=1980";
  data = {
    list: {
      filters: { place: null, band: null, work: null, placeName: null },
      rows: [row(1, "1980-01-01"), row(2, "1980-01-02"), row(3, "1980-01-03")],
      total: 3,
      years: [1980],
    },
    switching: null,
    deleted: null,
  } as unknown as ShowListPaneData;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Render the index and wait until its first read has filled the list. */
async function shown() {
  render(<ShowsIndex />);
  await screen.findByRole("table", { name: "Shows" });
}
const rows = () => screen.getAllByRole("row").filter((line) => line.id.startsWith("row-"));
const ids = () => rows().map((line) => Number(line.id.slice("row-".length)));
const cellOf = (line: HTMLElement, column: string) => within(line).getAllByRole("cell")[SHOW_COLUMNS.findIndex((c) => c.key === column)];
const searchBox = () => screen.getByRole("searchbox", { name: /^Search by date/ });
const count = () => screen.getAllByRole("status").find((line) => /show/.test(line.textContent ?? ""))?.textContent;
const addressNow = () => new URLSearchParams(window.location.search);

describe("ShowsIndex", () => {
  it("lists every show as one row with one link to its editor that keeps the search, with no pager, and the count", async () => {
    await shown();
    expect(rows().map((line) => line.querySelector("a")?.getAttribute("href"))).toEqual(["/admin/shows/1?q=1980", "/admin/shows/2?q=1980", "/admin/shows/3?q=1980"]);
    expect(rows().map((line) => line.querySelectorAll("a").length)).toEqual([1, 1, 1]);
    expect(screen.getByRole("heading", { level: 1, name: "Shows" })).toBeTruthy();
    expect(count()).toBe("3 shows");
    expect(screen.queryByRole("navigation", { name: /page/i })).toBeNull();
  });

  it("gives the header and every row the one template of the show columns", async () => {
    await shown();
    const lines = within(screen.getByRole("table", { name: "Shows" })).getAllByRole("row");
    expect(lines).toHaveLength(4);
    expect(new Set(lines.map((line) => line.style.gridTemplateColumns))).toEqual(new Set([gridTemplate(SHOW_COLUMNS)]));
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent?.replace(/[↑↓]/, ""))).toEqual(["Date", "Time", "Band", "Place", "Segments", "Words sung, documented", "Sources"]);
  });

  it("shows the date, the time, the band with its colour, the place with its tags, the segments, the words and the sources", async () => {
    data!.list.rows = [
      row(1, "1980-01-01", { time: "Early", band: "Invented Band", theme: "band-roadhog", segmentCount: 16, words: { done: 3, of: 16 }, citations: 4 }),
      row(2, "1980-01", { segmentCount: 0, words: { done: 0, of: 0 }, tags: [{ word: "day not known", tone: "doubt" }, { word: "not public", tone: "notpublic" }] }),
    ] as never;
    await shown();
    const [first, second] = rows();
    expect(first.className).toContain("band-roadhog");
    expect(cellOf(first, "time").textContent).toBe("Early");
    expect(cellOf(first, "band").textContent).toBe("Invented Band");
    expect(cellOf(first, "place").textContent).toBe("Test Hall");
    expect(cellOf(first, "segments").textContent).toBe("16");
    expect(cellOf(first, "sources").textContent).toBe("4");
    expect(cellOf(first, "sources").className).toContain("tabular-nums");
    // 3 of 16 words documented: the words and a bar at about 19%.
    const meter = within(cellOf(first, "words")).getByRole("meter");
    expect(cellOf(first, "words").textContent).toContain("3 of 16");
    expect((meter.firstElementChild as HTMLElement).style.width).toBe("19%");
    expect(cellOf(second, "segments").textContent).toBe("no setlist");
    expect(cellOf(second, "time").textContent).toBe("—");
    expect(within(second).getByText("day not known").className).toContain("text-doubt");
    expect(within(second).getByText("not public").className).toContain("text-notpublic");
    expect(within(first).queryByText("not public")).toBeNull();
  });

  it("keeps a long place name and both tags inside the Place cell: the name keeps its room, the tags shrink", async () => {
    const long = "The Invented Memorial Auditorium of the Northern Valley";
    data!.list.rows = [row(1, "1980-01", { placeName: long, tags: [{ word: "day not known", tone: "doubt" }, { word: "not public", tone: "notpublic" }] })] as never;
    await shown();
    const place = cellOf(rows()[0], "place");
    const name = place.querySelector<HTMLElement>("[data-part=place-name]")!;
    const tags = place.querySelector<HTMLElement>("[data-part=place-tags]")!;
    expect(name.textContent).toBe(long);
    expect(name.className).toContain("truncate");
    expect(name.className).toContain("max-w-[60%]");
    // The tags may shrink: no shrink-0 on their wrapper, and each tag ends in "…" with its words in its title.
    expect(tags.className).not.toContain("shrink-0");
    expect(tags.className).toContain("min-w-0");
    expect(tags.className).toContain("overflow-hidden");
    for (const word of ["day not known", "not public"]) {
      const tag = within(place).getByText(word);
      expect(tag.className).toContain("truncate");
      expect(tag.getAttribute("title")).toBe(word);
    }
    // Nothing of the place lies in the cell to its right.
    expect(cellOf(rows()[0], "segments").textContent).toBe("9");
  });

  it("narrows the grid as you type, with no new read, and keeps the search in the address and the row links", async () => {
    address = "";
    data!.list.rows = [row(1, "1980-01-01"), row(2, "1981-02-02", {}, { names: ["Invented Barn"] }), row(3, "1981-03-03")] as never;
    await shown();
    const reads = fetchMock.mock.calls.length;
    fireEvent.change(searchBox(), { target: { value: "1981" } });
    await waitFor(() => expect(ids()).toEqual([2, 3]));
    expect(count()).toBe("2 of 3 shows");
    fireEvent.change(searchBox(), { target: { value: "BARN" } });
    await waitFor(() => expect(ids()).toEqual([2]));
    expect(addressNow().get("q")).toBe("BARN");
    expect(rows()[0].querySelector("a")?.getAttribute("href")).toBe("/admin/shows/2?q=BARN");
    expect(fetchMock.mock.calls.length).toBe(reads);
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("clears the search with the × in the box and with Escape: every row comes back, the address drops it, the focus stays", async () => {
    address = "q=1980-01-02";
    await shown();
    await waitFor(() => expect(ids()).toEqual([2]));
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(() => expect(ids()).toEqual([1, 2, 3]));
    expect(document.activeElement).toBe(searchBox());
    expect(addressNow().has("q")).toBe(false);
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    fireEvent.change(searchBox(), { target: { value: "1980-01-03" } });
    await waitFor(() => expect(ids()).toEqual([3]));
    fireEvent.keyDown(searchBox(), { key: "Escape" });
    await waitFor(() => expect(ids()).toEqual([1, 2, 3]));
    expect((searchBox() as HTMLInputElement).value).toBe("");
  });

  it("sorts by each heading, both ways, with aria-sort and an arrow, and keeps the sort in the address", async () => {
    data!.list.rows = [row(1, "1980-01-01", { placeName: "B Hall", citations: 2 }), row(2, "1980-01-02", { placeName: "The A Hall", citations: 7 }), row(3, "1980-01-03", { placeName: "C Hall", citations: 0 })] as never;
    await shown();
    const heading = (name: string) => screen.getAllByRole("columnheader").find((cell) => cell.textContent?.startsWith(name))!;
    expect(heading("Date").getAttribute("aria-sort")).toBe("ascending");
    expect(heading("Place").getAttribute("aria-sort")).toBe("none");
    fireEvent.click(within(heading("Place")).getByRole("button"));
    // "The A Hall" sorts under A: the one name sort.
    expect(ids()).toEqual([2, 1, 3]);
    expect(heading("Place").getAttribute("aria-sort")).toBe("ascending");
    expect(heading("Place").textContent).toContain("↑");
    expect(heading("Date").getAttribute("aria-sort")).toBe("none");
    expect(addressNow().get("sort")).toBe("place");
    fireEvent.click(within(heading("Place")).getByRole("button"));
    expect(ids()).toEqual([3, 1, 2]);
    expect(heading("Place").getAttribute("aria-sort")).toBe("descending");
    expect(addressNow().get("dir")).toBe("desc");
    // A number column starts with the most.
    fireEvent.click(within(heading("Sources")).getByRole("button"));
    expect(ids()).toEqual([2, 1, 3]);
    expect(rows()[0].querySelector("a")?.getAttribute("href")).toBe("/admin/shows/2?q=1980&sort=sources");
  });

  it("opens an address with a sort in that sort; an old address's \"newest\" is the date, newest first", async () => {
    address = "sort=newest";
    await shown();
    expect(ids()).toEqual([3, 2, 1]);
    cleanup();
    address = "sort=changed";
    data!.list.rows = [row(1, "1980-01-01", {}, { changed: 5 }), row(2, "1980-01-02", {}, { changed: 9 }), row(3, "1980-01-03", {}, { changed: 1 })] as never;
    await shown();
    expect(ids()).toEqual([2, 1, 3]);
    expect(screen.getByRole("link", { name: "Clear the filter: Recently changed" })).toBeTruthy();
  });

  it("offers each band group as a choice that filters in the page, and shows the band in force in its tint with ✕", async () => {
    data!.list.rows = [row(1, "1980-01-01", {}, { group: "roadhog" }), row(2, "1980-01-02"), row(3, "1980-01-03", {}, { group: "roadhog" })] as never;
    await shown();
    const band = screen.getByRole("combobox", { name: "Band" }) as HTMLSelectElement;
    expect([...band.options].map((option) => option.textContent)).toEqual(["Any band", "Solo", "Roadhog", "Comfort", "Dinosaurs", "Ad Hoc", "Guest Appearances"]);
    fireEvent.change(band, { target: { value: "roadhog" } });
    expect(ids()).toEqual([1, 3]);
    expect(push).not.toHaveBeenCalled();
    expect(addressNow().toString()).toBe("q=1980&group=roadhog");
    const chip = screen.getByRole("link", { name: "Clear the filter: Roadhog" });
    expect(chip.getAttribute("href")).toBe("/admin/shows?q=1980");
    expect(chip.className).toContain("band-roadhog");
    fireEvent.click(chip);
    expect(ids()).toEqual([1, 2, 3]);
  });

  it("filters with the chips and the search together, on the full set", async () => {
    address = "";
    data!.list.rows = [
      row(1, "1980-01-01", {}, { wordsNotDone: true }),
      row(2, "1981-01-02", {}, { wordsNotDone: true, noSource: true, names: ["Invented Barn"] }),
      row(3, "1981-01-03", {}, { noSource: true, hidden: true, status: "CANCELED" }),
      row(4, "1981-01-04", {}, { wordsNotDone: true, names: ["Invented Barn"] }),
    ] as never;
    await shown();
    fireEvent.click(screen.getByRole("link", { name: "Words not done" }));
    expect(ids()).toEqual([1, 2, 4]);
    fireEvent.change(searchBox(), { target: { value: "barn" } });
    await waitFor(() => expect(ids()).toEqual([2, 4]));
    fireEvent.click(screen.getByRole("link", { name: "No source" }));
    expect(ids()).toEqual([2]);
    expect(count()).toBe("1 of 4 shows");
    expect(addressNow().toString()).toBe("q=barn&wordsNotDone=1&noSource=1");
    fireEvent.click(screen.getByRole("link", { name: "Clear the filter: Words not done" }));
    fireEvent.change(searchBox(), { target: { value: "" } });
    await waitFor(() => expect(ids()).toEqual([2, 3]));
    fireEvent.change(screen.getByRole("combobox", { name: "Public" }), { target: { value: "1" } });
    expect(ids()).toEqual([3]);
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), { target: { value: "TOOK_PLACE" } });
    expect(screen.getByText("No shows match.")).toBeTruthy();
  });

  it("shows the year in force as a chip with ✕, kept when another chip leaves it no shows", async () => {
    address = "q=1980&year=1981&noSource=1";
    render(<ShowsIndex />);
    await screen.findByText("No shows match.");
    const chip = screen.getByRole("link", { name: "Clear the filter: 1981" });
    expect(chip.getAttribute("href")).toBe("/admin/shows?q=1980&noSource=1");
    expect(chip.textContent).toContain("✕");
    expect(screen.queryByRole("combobox", { name: "Year" })).toBeNull();
  });

  it("adds the year in force to the years of the read, in their order", () => {
    expect(yearChoices([1979, 1982], 1981)).toEqual([1979, 1981, 1982]);
    expect(yearChoices([1982, 1979], 1981)).toEqual([1982, 1981, 1979]);
    expect(yearChoices([1979, 1980], 1980)).toEqual([1979, 1980]);
    expect(yearChoices([], 1981)).toEqual([1981]);
    expect(yearChoices([1979], undefined)).toEqual([1979]);
  });

  it("offers the years of the shows the other chips keep, and a year filters the grid", async () => {
    address = "group=comfort";
    data!.list.rows = [row(1, "1979-01-01", {}, { group: "comfort" }), row(2, "1980-01-02", {}, { group: "comfort" }), row(3, "1981-01-03")] as never;
    await shown();
    const year = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
    expect([...year.options].map((option) => option.textContent)).toEqual(["All years", "1979", "1980"]);
    expect(year.value).toBe("");
    expect(year.className).not.toContain("border-dashed");
    fireEvent.change(year, { target: { value: "1979" } });
    expect(ids()).toEqual([1]);
    expect(addressNow().toString()).toBe("year=1979&group=comfort");
  });

  it("sets \"Words not done\" and \"No source\" from dashed chips that link to their address, and clears each with its ✕", async () => {
    await shown();
    expect(screen.getByRole("link", { name: "Words not done" }).getAttribute("href")).toBe("/admin/shows?q=1980&wordsNotDone=1");
    expect(screen.getByRole("link", { name: "No source" }).getAttribute("href")).toBe("/admin/shows?q=1980&noSource=1");
    cleanup();
    address = "q=1980&wordsNotDone=1&noSource=1";
    await shown().catch(() => {});
    expect(screen.getByRole("link", { name: "Clear the filter: Words not done" }).getAttribute("href")).toBe("/admin/shows?q=1980&noSource=1");
    expect(screen.getByRole("link", { name: "Clear the filter: No source" }).getAttribute("href")).toBe("/admin/shows?q=1980&wordsNotDone=1");
  });

  it("reads Public and the status from the address into their chips and into the row links", async () => {
    address = "q=1980&notPublic=1&status=CANCELED";
    data!.list.rows = [row(1, "1980-01-01", {}, { hidden: true, status: "CANCELED" })] as never;
    await shown();
    expect(screen.getByRole("link", { name: "Clear the filter: Not public only" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Clear the filter: Canceled" })).toBeTruthy();
    const href = screen.getByRole("link", { name: "1980-01-01" }).getAttribute("href")!;
    expect(href).toContain("notPublic=1");
    expect(href).toContain("status=CANCELED");
  });

  it("sends only the filters a count of shows links to to the list read: no search, chip, sort, param of a show page nor `at`", async () => {
    address = "q=1980&notPublic=1&status=CANCELED&sort=newest&place=5&group=comfort&year=1980&wordsNotDone=1&noSource=1&row=abc&at=2&page=2";
    await shown().catch(() => {});
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "http://test");
    expect(url.pathname).toBe("/api/admin/show-list");
    expect(Object.fromEntries(url.searchParams)).toEqual({ place: "5" });
  });

  it("scrolls to the row of the show last opened, tints it and puts the keyboard on its link", async () => {
    address = "q=1980&at=3";
    await shown();
    await waitFor(() => expect(scrolled).toEqual(["row-3"]));
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "1980-01-03" }));
    expect(rows()[2].className).toContain("bg-band-selected");
    expect(rows()[0].className).not.toContain("bg-band-selected");
  });

  it("puts the grid in its own scroll, with the header row in view, at 900 px and wider", async () => {
    await shown();
    const scroll = screen.getByRole("table", { name: "Shows" }).parentElement!;
    expect(scroll.className).toContain("split:overflow-y-auto");
    expect(scroll.className).toContain("split:[&>[role=table]>[role=row]:first-child]:sticky");
  });

  it("brings back the last search of the session when the index opens by its plain link", async () => {
    sessionStorage.setItem("admin-list:/admin/shows", "q=1980-01-02");
    address = "";
    await act(async () => {
      render(<ShowsIndex />);
    });
    // Through the router: the page's search params then hold it, and the grid follows them.
    expect(replace).toHaveBeenCalledWith("/admin/shows?q=1980-01-02", { scroll: false });
  });

  it("shows the line of a delete that the read returns, with its Undo", async () => {
    data = { ...data!, deleted: { changesetId: 12, name: "the show of 1980-01-04, Test Hall", goes: [], undone: false } } as unknown as ShowListPaneData;
    await shown();
    expect(screen.getByRole("link", { name: "Undo the delete of the show of 1980-01-04, Test Hall" }).getAttribute("href")).toBe("/admin/changes/12/undo");
  });

  it("shows the switch-names form and a tick for each row, in a first column, when the read asks for it", async () => {
    data = { ...data!, switching: { names: [{ id: 1, label: "Old Hall" }, { id: 2, label: "New Hall" }], current: 1, recent: [] } } as unknown as ShowListPaneData;
    await shown();
    expect(screen.getAllByRole("checkbox", { name: /^Tick show / })).toHaveLength(3);
    expect(screen.getAllByRole("columnheader")[0].textContent).toBe("Tick");
    expect(rows()[0].style.gridTemplateColumns).toBe(`44px ${gridTemplate(SHOW_COLUMNS)}`);
  });
});
