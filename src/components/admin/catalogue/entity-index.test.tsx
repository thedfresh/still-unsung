import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntityIndex, RECORD_COLUMNS, type RecordKind } from "@/components/admin/catalogue/entity-index";
import { gridTemplate } from "@/components/admin/index/index-grid";
import { stubIndexRead } from "@/components/admin/index/stub-index-read";
import type { ListPaneData, ListPaneRow } from "@/lib/entity-lists";

// HSA-532 and HSA-548: the people, bands, places and sources lists on the index grid. Each has one
// grid of every record with one template, its chips and the count. The search, the chips and the
// column headings filter and sort the grid in the browser, with no new read; the address keeps
// them. What each chip keeps agrees with the server's filters (tests/db/admin-list-filters.test.ts).
// Invented data only. The list read is the real hook on a stubbed global fetch, so a test sees the
// address it asks for. Also the lines every catalogue list keeps (HSA-435, HSA-502): Public, the
// empty line, the deleted line and the search.

const replace = vi.fn();
const push = vi.fn();
const fetchMock = vi.fn();
const scrolled: string[] = [];
let address = "";
let pathname = "/admin/people";
let data: ListPaneData | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(address),
  useRouter: () => ({ replace, push, refresh: () => {} }),
}));

const record = (id: number, name: string, over: Partial<ListPaneRow> = {}, grid: Partial<ListPaneRow["grid"]> = {}): ListPaneRow => ({
  id,
  name,
  shows: null,
  tags: [],
  ...over,
  grid: { names: [name], changed: id, hidden: false, kind: over.facts?.kind ? over.facts.kind.toLowerCase() : "none", ...grid },
});
const page = (rows: ListPaneRow[], over: Partial<ListPaneData> = {}): ListPaneData => ({ rows, total: rows.length, types: null, deleted: null, ...over });

const TITLES: Record<RecordKind, string> = { people: "People", bands: "Bands", places: "Places", sources: "Sources" };

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
  stubIndexRead(fetchMock, () => data, scrolled);
  address = "";
  data = page([]);
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Render one list and wait until its first read has filled it. */
async function shown(kind: RecordKind) {
  pathname = `/admin/${kind}`;
  render(<EntityIndex kind={kind} />);
  await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
}
const rows = () => screen.queryAllByRole("row").filter((line) => line.id.startsWith("row-"));
const names = () => rows().map((line) => line.querySelector("a")?.textContent);
const cellOf = (kind: RecordKind, line: HTMLElement, column: string) => within(line).getAllByRole("cell")[RECORD_COLUMNS[kind].findIndex((c) => c.key === column)];
const chipLink = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
const count = () => screen.getAllByRole("status").find((line) => line.closest("[class*=flex-wrap]") && /\d|No /.test(line.textContent ?? ""))?.textContent;
const addressNow = () => new URLSearchParams(window.location.search).toString();
const heading = (name: string) => screen.getAllByRole("columnheader").find((cell) => cell.textContent?.replace(/[↑↓]/, "") === name)!;

describe("each list's grid", () => {
  it.each([
    ["people", ["Name", "Roles", "Shows", "First", "Last", "Page text"]],
    ["bands", ["Name", "Shows", "First", "Last", "Members", "Page text"]],
    ["places", ["Name", "Inside", "Kind", "Shows", "Page text"]],
    ["sources", ["Name", "Kind", "Creators", "Date", "Facts cited"]],
  ] as const)("%s: the header and every row take the one template of its columns, and each heading sorts", async (kind, labels) => {
    data = page([record(1, "Invented One", { facts: { kind: "venue" } }), record(2, "Invented Two", { facts: { kind: "venue" } })]);
    await shown(kind);
    const lines = within(screen.getByRole("table", { name: TITLES[kind] })).getAllByRole("row");
    expect(lines).toHaveLength(3);
    expect(new Set(lines.map((line) => line.style.gridTemplateColumns))).toEqual(new Set([gridTemplate(RECORD_COLUMNS[kind])]));
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent?.replace(/[↑↓]/, ""))).toEqual(labels);
    for (const label of labels) expect(heading(label).getAttribute("aria-sort")).toBe(label === (kind === "sources" ? "Date" : "Name") ? "ascending" : "none");
    expect(screen.getByRole("heading", { level: 1, name: TITLES[kind] })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: /page/i })).toBeNull();
  });

  it("keeps a long name in its cell: no shrink-0 in the Name cell, and the name ends in an ellipsis", async () => {
    const long = "The Invented Society of Long Names and Their Friends from the Northern Valley";
    data = page([record(1, long, { tags: [{ word: "not public", tone: "notpublic" }] })]);
    await shown("people");
    const name = cellOf("people", rows()[0], "name");
    expect(name.querySelector("[class*=shrink-0]")).toBeNull();
    expect(name.querySelector("[data-part=title]")!.className).toContain("truncate");
    expect(within(name).getByText("not public").className).toContain("text-notpublic");
  });
});

describe("the people list", () => {
  it("shows the roles, the shows, the first and last years and the page text", async () => {
    data = page([
      record(1, "Invented Player", { shows: 12, facts: { roles: ["musician", "singer"], first: 1984, last: 1990, pageText: true } }),
      record(2, "Invented Nobody", { shows: 0, facts: { roles: [], first: null, last: null, pageText: false } }),
    ]);
    await shown("people");
    const [nobody, player] = rows();
    expect(cellOf("people", player, "roles").textContent).toBe("musician, singer");
    expect(cellOf("people", player, "shows").textContent).toBe("12");
    expect(cellOf("people", player, "first").textContent).toBe("1984");
    expect(cellOf("people", player, "last").textContent).toBe("1990");
    expect(within(cellOf("people", player, "pageText")).getByText("Written").className).toContain("text-kind-notes");
    expect(cellOf("people", nobody, "roles").textContent).toBe("—");
    expect(cellOf("people", nobody, "first").textContent).toBe("—");
    expect(cellOf("people", nobody, "pageText").textContent).toBe("None");
    expect(count()).toBe("2 people");
  });

  it("offers each role from a dashed chip that filters in the page, and shows the role in force with ✕", async () => {
    address = "q=invented";
    data = page([record(1, "Invented Taper", { facts: { roles: ["taper"] } }), record(2, "Invented Writer", { facts: { roles: ["writer"] } })]);
    await shown("people");
    const role = screen.getByRole("combobox", { name: "Role" }) as HTMLSelectElement;
    expect([...role.options].map((option) => option.textContent)).toEqual(["Any role", "Musicians", "Singers", "Writers", "Authors", "Tapers", "Contributors"]);
    fireEvent.change(role, { target: { value: "taper" } });
    expect(names()).toEqual(["Invented Taper"]);
    expect(push).not.toHaveBeenCalled();
    expect(addressNow()).toBe("q=invented&role=taper");
    expect(chipLink("Clear the filter: Tapers")).toBe("/admin/people?q=invented");
  });

  it("sets \"No page text\" from a dashed chip and clears it with its ✕", async () => {
    address = "q=invented";
    data = page([record(1, "Invented Writer", { facts: { roles: ["writer"], pageText: false } }), record(2, "Invented Done", { facts: { pageText: true } })]);
    await shown("people");
    expect(chipLink("No page text")).toBe("/admin/people?q=invented&noPageText=1");
    fireEvent.click(screen.getByRole("link", { name: "No page text" }));
    expect(names()).toEqual(["Invented Writer"]);
    cleanup();
    address = "q=invented&noPageText=1&role=writer";
    await shown("people");
    expect(chipLink("Clear the filter: No page text")).toBe("/admin/people?q=invented&role=writer");
  });
});

describe("the bands list", () => {
  it("shows the band's colour dot, its shows, years, members and page text, and its chips", async () => {
    data = page([record(1, "Invented Band", { shows: 3, theme: "band-invented", facts: { first: 1984, last: 1986, members: 4, pageText: false } })]);
    await shown("bands");
    const [band] = rows();
    expect(band.className).toContain("band-invented");
    expect(cellOf("bands", band, "name").querySelector("[data-part=title]")!.className).toContain("before:bg-band-bar");
    expect([cellOf("bands", band, "shows"), cellOf("bands", band, "first"), cellOf("bands", band, "last"), cellOf("bands", band, "members")].map((cell) => cell.textContent)).toEqual(["3", "1984", "1986", "4"]);
    expect(cellOf("bands", band, "pageText").textContent).toBe("None");
    expect(within(screen.getByRole("list", { name: "Filters" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["No page text", "Public and not publicNot public only▾", "Recently changed"]);
  });

  it("sorts by a number column, the most first, then the other way", async () => {
    data = page([record(1, "Invented A", { shows: 3 }), record(2, "Invented B", { shows: 9 }), record(3, "Invented C", { shows: 0 })]);
    await shown("bands");
    fireEvent.click(within(heading("Shows")).getByRole("button"));
    expect(names()).toEqual(["Invented B", "Invented A", "Invented C"]);
    expect(heading("Shows").getAttribute("aria-sort")).toBe("descending");
    expect(addressNow()).toBe("sort=shows");
    fireEvent.click(within(heading("Shows")).getByRole("button"));
    expect(names()).toEqual(["Invented C", "Invented A", "Invented B"]);
    expect(addressNow()).toBe("sort=shows&dir=asc");
    expect(screen.getByRole("link", { name: "Invented C" }).getAttribute("href")).toBe("/admin/bands/3?sort=shows&dir=asc");
  });
});

describe("the places list", () => {
  const types = { options: [{ value: "venue", label: "Venues" }, { value: "city", label: "Cities" }, { value: "all", label: "All places" }, { value: "none", label: "No kind set" }], value: "venue", defaultValue: "venue" };

  it("shows the name, the places it is inside, the kind, the shows and the page text", async () => {
    data = page([record(1, "Invented New Hall", { shows: 7, facts: { inside: ["Invented Town", "Invented State"], kind: "venue", pageText: true } })], { types });
    await shown("places");
    const [hall] = rows();
    expect(cellOf("places", hall, "name").textContent).toBe("Invented New Hall");
    expect(cellOf("places", hall, "inside").textContent).toBe("Invented Town, Invented State");
    expect(cellOf("places", hall, "kind").textContent).toBe("venue");
    expect(cellOf("places", hall, "shows").textContent).toBe("7");
    expect(cellOf("places", hall, "pageText").textContent).toBe("Written");
  });

  it("offers the kinds from a raised chip, venues by default, and a kind filters in the page", async () => {
    data = page([record(1, "Invented Hall", { facts: { kind: "venue" } }), record(2, "Invented Town", { facts: { kind: "city" } })], { types });
    address = "q=invented";
    await shown("places");
    expect(names()).toEqual(["Invented Hall"]);
    const kind = screen.getByRole("combobox", { name: "Kind" }) as HTMLSelectElement;
    expect([...kind.options].map((option) => option.textContent)).toEqual(["Venues", "Cities", "All places", "No kind set"]);
    expect(kind.value).toBe("venue");
    fireEvent.change(kind, { target: { value: "city" } });
    expect(names()).toEqual(["Invented Town"]);
    expect(addressNow()).toBe("q=invented&type=city");
  });

  it("matches the search on the places a place is inside", async () => {
    data = page([record(1, "Invented Hall", { facts: { kind: "venue" } }, { names: ["Invented Hall", "Invented Olympia"] }), record(2, "Invented Barn", { facts: { kind: "venue" } })], { types });
    address = "q=olympia";
    await shown("places");
    expect(names()).toEqual(["Invented Hall"]);
  });

  it("shows a kind other than venues in force, with ✕ back to venues; the default leaves the address", async () => {
    data = page([], { types });
    address = "type=city&q=invented";
    await shown("places");
    expect(screen.queryByRole("combobox", { name: "Kind" })).toBeNull();
    expect(chipLink("Clear the filter: Cities")).toBe("/admin/places?q=invented");
    expect(chipLink("No page text")).toBe("/admin/places?q=invented&type=city&noPageText=1");
  });

  it("shows the kind in the address at once, before the first read ends", () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    address = "type=city";
    pathname = "/admin/places";
    render(<EntityIndex kind="places" />);
    expect(chipLink("Clear the filter: Cities")).toBe("/admin/places");
  });
});

describe("the sources list", () => {
  const types = { options: [{ value: "", label: "Any kind" }, { value: "book", label: "Book" }, { value: "none", label: "No kind set" }], value: "", defaultValue: "" };

  it("shows the kind, the creators, the date and the facts cited", async () => {
    data = page([record(1, "Invented Book", { facts: { kind: "Book", creators: ["Invented Author", "Invented Editor"], date: { text: "1990", order: 19900000 }, citations: 2 } })], { types });
    await shown("sources");
    const [book] = rows();
    expect(["kind", "creators", "date", "citations"].map((column) => cellOf("sources", book, column).textContent)).toEqual(["Book", "Invented Author; Invented Editor", "1990", "2"]);
  });

  it("offers the kinds from a dashed chip, shows the kind in force with ✕, and sets \"Not cited yet\"", async () => {
    data = page([record(1, "Invented Book", { facts: { kind: "Book", citations: 0 } }), record(2, "Invented List", { facts: { kind: "Tape list", citations: 0 } }), record(3, "Invented Cited", { facts: { kind: "Book", citations: 2 } })], { types });
    address = "q=invented";
    await shown("sources");
    fireEvent.change(screen.getByRole("combobox", { name: "Kind" }), { target: { value: "book" } });
    expect(names()).toEqual(["Invented Book", "Invented Cited"]);
    expect(chipLink("Not cited yet")).toBe("/admin/sources?q=invented&type=book&notCited=1");
    fireEvent.click(screen.getByRole("link", { name: "Not cited yet" }));
    expect(names()).toEqual(["Invented Book"]);
    expect(chipLink("Clear the filter: Book")).toBe("/admin/sources?q=invented&notCited=1");
    expect(chipLink("Clear the filter: Not cited yet")).toBe("/admin/sources?q=invented&type=book");
  });

  it("shows the kind in the address at once, before the first read ends", () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    address = "type=tape list";
    pathname = "/admin/sources";
    render(<EntityIndex kind="sources" />);
    expect(chipLink("Clear the filter: Tape list")).toBe("/admin/sources");
  });
});

describe("what every list keeps (HSA-435, HSA-502, HSA-548)", () => {
  it("reads every record once: no search, chip, sort nor `at` goes to the list read", async () => {
    address = "q=invented&notPublic=1&sort=name-desc&role=taper&noPageText=1&at=2";
    await shown("people");
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "http://test");
    expect(url.pathname).toBe("/api/admin/list");
    expect(Object.fromEntries(url.searchParams)).toEqual({ kind: "people" });
  });

  it("reads the Public filter into its chip, keeps it in the row links, and filters the grid by it", async () => {
    address = "notPublic=1&q=Invented";
    data = page([record(4, "Invented Hidden Band", { tags: [{ word: "not public", tone: "notpublic" }] }, { hidden: true }), record(5, "Invented Shown Band")]);
    await shown("bands");
    expect(chipLink("Clear the filter: Not public only")).toBe("/admin/bands?q=Invented");
    expect(names()).toEqual(["Invented Hidden Band"]);
    expect(screen.getByRole("link", { name: "Invented Hidden Band" }).getAttribute("href")).toBe("/admin/bands/4?q=Invented&notPublic=1");
  });

  it("sorts by the last change from the \"Recently changed\" chip; an old address's sort still opens in its order", async () => {
    data = page([record(1, "Invented A", {}, { changed: 5 }), record(2, "Invented B", {}, { changed: 9 }), record(3, "Invented C", {}, { changed: 1 })]);
    await shown("people");
    fireEvent.click(screen.getByRole("link", { name: "Recently changed" }));
    expect(names()).toEqual(["Invented B", "Invented A", "Invented C"]);
    expect(addressNow()).toBe("sort=changed");
    fireEvent.click(screen.getByRole("link", { name: "Clear the filter: Recently changed" }));
    expect(names()).toEqual(["Invented A", "Invented B", "Invented C"]);
    cleanup();
    address = "sort=name-desc";
    await shown("people");
    expect(names()).toEqual(["Invented C", "Invented B", "Invented A"]);
  });

  it("scrolls to the row last opened and tints it", async () => {
    address = "q=invented&at=2";
    data = page([record(1, "Invented One"), record(2, "Invented Two")]);
    await shown("sources");
    await waitFor(() => expect(scrolled).toEqual(["row-2"]));
    expect(rows()[1].className).toContain("bg-band-selected");
  });

  it("offers to make the searched name as a new band when nothing matches", async () => {
    address = "q=Invented%20Nobody";
    await shown("bands");
    expect(chipLink("Make it as a new band instead")).toBe("/admin/bands?new=1&name=Invented%20Nobody");
  });

  it("shows the deleted line with the Undo of that change", async () => {
    address = "deleted=7";
    data = page([], { deleted: { changesetId: 7, name: "the band Invented Gone", goes: ["the band"], undone: false } });
    await shown("bands");
    expect(fetchMock.mock.calls[0]![0]).toContain("deleted=7");
    expect(chipLink("Undo the delete of the band Invented Gone")).toBe("/admin/changes/7/undo");
  });

  it("narrows the grid as you type, with no new read; the address keeps the search and the chips, and so does the session", async () => {
    address = "q=Invented&noPageText=1";
    data = page([record(1, "Invented One", { facts: { pageText: false } }), record(2, "Invented Two", { facts: { pageText: false } }), record(3, "Invented Three", { facts: { pageText: true } })]);
    await shown("bands");
    expect(names()).toEqual(["Invented One", "Invented Two"]);
    const reads = fetchMock.mock.calls.length;
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "invented two" } });
    await waitFor(() => expect(names()).toEqual(["Invented Two"]));
    expect(count()).toBe("1 of 3 bands");
    expect(addressNow()).toBe("q=invented+two&noPageText=1");
    expect(sessionStorage.getItem("admin-list:/admin/bands")).toBe("q=invented+two&noPageText=1");
    expect(fetchMock.mock.calls.length).toBe(reads);
    expect(replace).not.toHaveBeenCalled();
  });

  it("clears the search with its × and with Escape, and the focus stays in the box", async () => {
    address = "q=one";
    data = page([record(1, "Invented One"), record(2, "Invented Two")]);
    await shown("bands");
    const box = screen.getByRole("searchbox", { name: "Search by name" }) as HTMLInputElement;
    await waitFor(() => expect(names()).toEqual(["Invented One"]));
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(() => expect(names()).toEqual(["Invented One", "Invented Two"]));
    expect(document.activeElement).toBe(box);
    expect(addressNow()).toBe("");
    fireEvent.change(box, { target: { value: "two" } });
    await waitFor(() => expect(names()).toEqual(["Invented Two"]));
    fireEvent.keyDown(box, { key: "Escape" });
    await waitFor(() => expect(names()).toEqual(["Invented One", "Invented Two"]));
    expect(box.value).toBe("");
  });
});
