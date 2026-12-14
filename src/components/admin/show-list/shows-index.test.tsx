import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gridTemplate } from "@/components/admin/index/index-grid";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import { SHOW_COLUMNS, ShowsIndex, yearChoices } from "./shows-index";

// HSA-439, HSA-404, HSA-502 and HSA-530: the full-width Shows index. One grid of shows with one
// template, the filter chips (year, band, "Words not done", "No source") and the count; the filters
// go to the address and on to the list read; the row last opened is scrolled to. What each filter
// keeps is tested in tests/db/admin-list-filters.test.ts. Invented data only. The list read is the
// real hook on a stubbed global fetch, so a test sees the address it asks for.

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
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} /> }));

const row = (id: number, date: string, over: object = {}) => ({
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
});

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: true, json: async () => data }));
  vi.stubGlobal("fetch", fetchMock);
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.id);
  };
  address = "q=1980";
  data = {
    list: {
      filters: { place: null, band: null, work: null, placeName: null },
      rows: [row(1, "1980-01-01"), row(2, "1980-01-02"), row(3, "1980-01-03")],
      total: 3,
      page: 1,
      pageCount: 1,
      years: [1979, 1980],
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
const cellOf = (line: HTMLElement, column: string) => within(line).getAllByRole("cell")[SHOW_COLUMNS.findIndex((c) => c.key === column)];

describe("ShowsIndex", () => {
  it("lists each show as one row with one link to its editor that keeps the search, and the count with the order", async () => {
    await shown();
    expect(rows().map((line) => line.querySelector("a")?.getAttribute("href"))).toEqual(["/admin/shows/1?q=1980", "/admin/shows/2?q=1980", "/admin/shows/3?q=1980"]);
    expect(rows().map((line) => line.querySelectorAll("a").length)).toEqual([1, 1, 1]);
    expect(screen.getByRole("heading", { level: 1, name: "Shows" })).toBeTruthy();
    expect(screen.getByText("3 shows · oldest first")).toBeTruthy();
  });

  it("gives the header and every row the one template of the show columns", async () => {
    await shown();
    const lines = within(screen.getByRole("table", { name: "Shows" })).getAllByRole("row");
    expect(lines).toHaveLength(4);
    expect(new Set(lines.map((line) => line.style.gridTemplateColumns))).toEqual(new Set([gridTemplate(SHOW_COLUMNS)]));
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Date", "Time", "Band", "Place", "Segments", "Words sung, documented", "Sources"]);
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

  it("offers the sorts oldest first (the default), newest first and recently changed", async () => {
    await shown();
    const sort = screen.getByRole("combobox", { name: "Sort by" }) as HTMLSelectElement;
    expect([...sort.options].map((option) => option.textContent)).toEqual(["Oldest first", "Newest first", "Recently changed"]);
    expect(sort.value).toBe("oldest");
  });

  it("offers each band group as a choice, and shows the band in force in its tint with ✕ that keeps the search and leaves the page", async () => {
    address = "q=1980&page=2";
    await shown();
    const band = screen.getByRole("combobox", { name: "Band" }) as HTMLSelectElement;
    expect([...band.options].map((option) => option.textContent)).toEqual(["Any band", "Solo", "Roadhog", "Comfort", "Dinosaurs", "Ad Hoc", "Guest Appearances"]);
    fireEvent.change(band, { target: { value: "robert-hunter" } });
    expect(push).toHaveBeenLastCalledWith("/admin/shows?q=1980&group=robert-hunter", { scroll: false });
    cleanup();
    address = "q=1980&page=2&group=roadhog";
    await shown();
    const chip = screen.getByRole("link", { name: "Clear the filter: Roadhog" });
    expect(chip.getAttribute("href")).toBe("/admin/shows?q=1980");
    expect(chip.className).toContain("band-roadhog");
  });

  it("shows the year in force as a chip with ✕, kept when another chip leaves it no shows", async () => {
    address = "q=1980&page=2&year=1981&noSource=1";
    data!.list.years = [1979, 1980];
    await shown();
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

  it("offers each year the read returns as a choice, and keeps the band", async () => {
    address = "group=comfort";
    await shown();
    const year = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
    expect([...year.options].map((option) => option.textContent)).toEqual(["All years", "1979", "1980"]);
    expect(year.value).toBe("");
    expect(year.className).not.toContain("border-dashed");
    fireEvent.change(year, { target: { value: "1979" } });
    expect(push).toHaveBeenLastCalledWith("/admin/shows?group=comfort&year=1979", { scroll: false });
  });

  it("sets \"Words not done\" and \"No source\" from dashed chips, and clears each with its ✕", async () => {
    address = "q=1980&page=2";
    await shown();
    expect(screen.getByRole("link", { name: "Words not done" }).getAttribute("href")).toBe("/admin/shows?q=1980&wordsNotDone=1");
    expect(screen.getByRole("link", { name: "No source" }).getAttribute("href")).toBe("/admin/shows?q=1980&noSource=1");
    cleanup();
    address = "q=1980&wordsNotDone=1&noSource=1";
    await shown();
    expect(screen.getByRole("link", { name: "Clear the filter: Words not done" }).getAttribute("href")).toBe("/admin/shows?q=1980&noSource=1");
    expect(screen.getByRole("link", { name: "Clear the filter: No source" }).getAttribute("href")).toBe("/admin/shows?q=1980&wordsNotDone=1");
  });

  it("puts Public and the status in the address, both kept, and on page 1", async () => {
    address = "q=1980&page=3&group=solo";
    await shown();
    fireEvent.change(screen.getByRole("combobox", { name: "Public" }), { target: { value: "1" } });
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining("notPublic=1"), { scroll: false });
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), { target: { value: "CANCELED" } });
    const last = replace.mock.calls.at(-1)![0] as string;
    expect(last).toContain("notPublic=1");
    expect(last).toContain("status=CANCELED");
    expect(last).toContain("q=1980");
    expect(last).not.toContain("page=");
  });

  it("reads both filters from the address into the two boxes and into the row links", async () => {
    address = "q=1980&notPublic=1&status=CANCELED";
    await shown();
    expect((screen.getByRole("combobox", { name: "Public" }) as HTMLSelectElement).value).toBe("1");
    expect((screen.getByRole("combobox", { name: "Status" }) as HTMLSelectElement).value).toBe("CANCELED");
    const href = screen.getByRole("link", { name: "1980-01-01" }).getAttribute("href")!;
    expect(href).toContain("notPublic=1");
    expect(href).toContain("status=CANCELED");
  });

  it("sends the filters and the search to the list read, and no param of a show page nor `at`", async () => {
    address = "q=1980&notPublic=1&status=CANCELED&sort=newest&place=5&group=comfort&year=1980&wordsNotDone=1&noSource=1&row=abc&at=2";
    await shown();
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "http://test");
    expect(url.pathname).toBe("/api/admin/show-list");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "1980", notPublic: "1", status: "CANCELED", sort: "newest", place: "5", group: "comfort", year: "1980", wordsNotDone: "1", noSource: "1",
    });
    expect(screen.getByText("3 shows · newest first")).toBeTruthy();
  });

  it("scrolls to the row of the show last opened, tints it and puts the keyboard on its link", async () => {
    address = "q=1980&at=3";
    await shown();
    await waitFor(() => expect(scrolled).toEqual(["row-3"]));
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "1980-01-03" }));
    expect(rows()[2].className).toContain("bg-band-selected");
    expect(rows()[0].className).not.toContain("bg-band-selected");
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
