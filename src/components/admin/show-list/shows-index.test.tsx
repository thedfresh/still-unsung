import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import { ShowsIndex } from "./shows-index";

// HSA-439, HSA-404 and HSA-502: the full-width Shows index. Rows are one line with one link, the
// filters go to the address and on to the list read, the band chips and year links keep the other
// filters, and the row last opened is scrolled to. What each filter keeps is tested in
// tests/db/admin-list-filters.test.ts. Invented data only. The list read is the real hook on a
// stubbed global fetch, so a test sees the address it asks for.

const replace = vi.fn();
const fetchMock = vi.fn();
const scrolled: string[] = [];
let address = "q=1980";
let data: ShowListPaneData | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/shows",
  useSearchParams: () => new URLSearchParams(address),
  useRouter: () => ({ replace, push: () => {}, refresh: () => {} }),
}));
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} /> }));

const row = (id: number, date: string, over: object = {}) => ({
  id,
  date,
  placeName: "Test Hall",
  band: null,
  showType: "Concert",
  setCount: 2,
  segmentCount: 9,
  placeId: null,
  bandId: null,
  stripe: "band-ad-hoc band-stripe",
  tags: [],
  publicHref: null,
  ...over,
});

beforeEach(() => {
  replace.mockReset();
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
  await screen.findByText(/Page \d+ of \d+\./);
}
const rows = () => screen.getAllByRole("listitem").filter((item) => item.id.startsWith("row-"));

describe("ShowsIndex", () => {
  it("lists each show as one line with one link to its editor that keeps the search", async () => {
    await shown();
    expect(rows().map((item) => item.querySelector("a")?.getAttribute("href"))).toEqual(["/admin/shows/1?q=1980", "/admin/shows/2?q=1980", "/admin/shows/3?q=1980"]);
    expect(rows().map((item) => item.querySelectorAll("a").length)).toEqual([1, 1, 1]);
    expect(screen.getByText(/Page \d+ of \d+\./).textContent).toBe("3 shows. Page 1 of 1.");
  });

  it("shows the date, the place, the band, the counts, the band stripe and only the tags the row has", async () => {
    data!.list.rows = [
      row(1, "1980-01-01", { band: "Invented Band", stripe: "band-roadhog band-stripe" }),
      row(2, "1980-01", { tags: [{ word: "day not known", tone: "doubt" }, { word: "not public", tone: "notpublic" }] }),
    ] as never;
    await shown();
    const [first, second] = rows();
    expect(first.textContent).toContain("Test Hall");
    expect(first.textContent).toContain("Invented Band");
    expect(first.textContent).toContain("2 sets, 9 segments");
    expect(first.className).toContain("band-roadhog band-stripe");
    expect(within(second).getByText("day not known").className).toContain("text-doubt");
    expect(within(second).getByText("not public").className).toContain("text-notpublic");
    expect(within(first).queryByText("not public")).toBeNull();
  });

  it("offers the sorts oldest first (the default), newest first and recently changed", async () => {
    await shown();
    const sort = screen.getByRole("combobox", { name: "Sort by" }) as HTMLSelectElement;
    expect([...sort.options].map((option) => option.textContent)).toEqual(["Oldest first", "Newest first", "Recently changed"]);
    expect(sort.value).toBe("oldest");
  });

  it("offers a chip for each band group, keeping the search and leaving the page", async () => {
    address = "q=1980&page=2&group=roadhog";
    await shown();
    const chips = within(screen.getByRole("navigation", { name: "Band" })).getAllByRole("link");
    expect(chips.map((chip) => chip.textContent)).toEqual(["All", "Solo", "Roadhog", "Comfort", "Dinosaurs", "Ad Hoc", "Guest Appearances"]);
    expect(chips.filter((chip) => chip.getAttribute("aria-current")).map((chip) => chip.textContent)).toEqual(["Roadhog"]);
    expect(chips[0].getAttribute("href")).toBe("/admin/shows?q=1980");
    expect(chips[1].getAttribute("href")).toBe("/admin/shows?q=1980&group=robert-hunter");
  });

  it("offers a link for each year the read returns, and keeps the band chip", async () => {
    address = "group=comfort&year=1980";
    await shown();
    const years = within(screen.getByRole("navigation", { name: "Year" })).getAllByRole("link");
    expect(years.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["All years", "/admin/shows?group=comfort"],
      ["1979", "/admin/shows?group=comfort&year=1979"],
      ["1980", "/admin/shows?group=comfort&year=1980"],
    ]);
    expect(years[2].getAttribute("aria-current")).toBe("true");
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
    address = "q=1980&notPublic=1&status=CANCELED&sort=newest&place=5&group=comfort&year=1980&row=abc&at=2";
    await shown();
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "http://test");
    expect(url.pathname).toBe("/api/admin/show-list");
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "1980", notPublic: "1", status: "CANCELED", sort: "newest", place: "5", group: "comfort", year: "1980" });
  });

  it("scrolls to the row of the show last opened, marks it and puts the keyboard on its link", async () => {
    address = "q=1980&at=3";
    await shown();
    await waitFor(() => expect(scrolled).toEqual(["row-3"]));
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "1980-01-03" }));
    expect(rows()[2].className).toContain("outline-ink");
    expect(rows()[0].className).not.toContain("outline-ink");
  });

  it("shows the line of a delete that the read returns, with its Undo", async () => {
    data = { ...data!, deleted: { changesetId: 12, name: "the show of 1980-01-04, Test Hall", goes: [], undone: false } } as unknown as ShowListPaneData;
    await shown();
    expect(screen.getByRole("link", { name: "Undo the delete of the show of 1980-01-04, Test Hall" }).getAttribute("href")).toBe("/admin/changes/12/undo");
  });

  it("shows the switch-names form and a tick for each row when the read asks for it", async () => {
    data = { ...data!, switching: { names: [{ id: 1, label: "Old Hall" }, { id: 2, label: "New Hall" }], current: 1, recent: [] } } as unknown as ShowListPaneData;
    await shown();
    expect(screen.getAllByRole("checkbox", { name: /^Tick show / })).toHaveLength(3);
  });
});
