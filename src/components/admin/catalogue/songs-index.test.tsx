import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gridTemplate } from "@/components/admin/index/index-grid";
import type { ListPaneData, ListPaneRow } from "@/lib/entity-lists";
import { stubIndexRead } from "@/components/admin/index/stub-index-read";
import { SONG_COLUMNS, SongsIndex } from "./songs-index";

// HSA-531: the song list on the index grid. One grid of songs with one template, the four chips
// (the kind, "Played by <band>", "Words not done", "Lyrics not groomed") and the count; the chips
// go to the address and on to the list read. What each chip keeps is tested in
// tests/db/admin-list-filters.test.ts. Invented data only. The list read is the real hook on a
// stubbed global fetch, so a test sees the address it asks for.

const replace = vi.fn();
const push = vi.fn();
const fetchMock = vi.fn();
const scrolled: string[] = [];
let address = "q=invented";
let data: ListPaneData | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/works",
  useSearchParams: () => new URLSearchParams(address),
  useRouter: () => ({ replace, push, refresh: () => {} }),
}));
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} /> }));

const song = (id: number, name: string, over: Partial<ListPaneRow> = {}): ListPaneRow => ({
  id,
  name,
  detail: "song",
  shows: 0,
  tags: [],
  song: { first: null, last: null, lyricsGroomed: false, words: { done: 0, of: 0 }, citations: 0 },
  ...over,
});

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
  stubIndexRead(fetchMock, () => data, scrolled);
  address = "q=invented";
  data = {
    rows: [song(1, "Invented Alpha"), song(2, "The Invented Beta"), song(3, "Invented Gamma")],
    total: 3,
    page: 1,
    pageCount: 1,
    types: null,
    deleted: null,
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Render the list and wait until its first read has filled it. */
async function shown() {
  render(<SongsIndex />);
  await screen.findByRole("table", { name: "Songs" });
}
const rows = () => screen.getAllByRole("row").filter((line) => line.id.startsWith("row-"));
const cellOf = (line: HTMLElement, column: string) => within(line).getAllByRole("cell")[SONG_COLUMNS.findIndex((c) => c.key === column)];

describe("SongsIndex", () => {
  it("lists each song as one row with one link to its editor that keeps the search, and the count with the order", async () => {
    await shown();
    expect(rows().map((line) => line.querySelector("a")?.getAttribute("href"))).toEqual(["/admin/works/1?q=invented", "/admin/works/2?q=invented", "/admin/works/3?q=invented"]);
    expect(rows().map((line) => line.querySelectorAll("a").length)).toEqual([1, 1, 1]);
    expect(screen.getByRole("heading", { level: 1, name: "Songs" })).toBeTruthy();
    expect(screen.getByText("3 songs · A to Z")).toBeTruthy();
  });

  it("gives the header and every row the one template of the song columns", async () => {
    await shown();
    const lines = within(screen.getByRole("table", { name: "Songs" })).getAllByRole("row");
    expect(lines).toHaveLength(4);
    expect(new Set(lines.map((line) => line.style.gridTemplateColumns))).toEqual(new Set([gridTemplate(SONG_COLUMNS)]));
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Title", "Shows", "First", "Last", "Lyrics", "Words sung, documented", "Sources"]);
  });

  it("shows the title, the shows, the first and last years, the lyrics, the words and the sources", async () => {
    data!.rows = [
      song(1, "Invented Alpha", { shows: 9, song: { first: 1982, last: 1983, lyricsGroomed: true, words: { done: 3, of: 9 }, citations: 2 } }),
      song(2, "The Invented Beta", { tags: [{ word: "not public", tone: "notpublic" }] }),
    ];
    await shown();
    const [first, second] = rows();
    expect(cellOf(first, "title").textContent).toBe("Invented Alpha");
    expect(cellOf(first, "shows").textContent).toBe("9");
    expect(cellOf(first, "shows").className).toContain("tabular-nums");
    expect(cellOf(first, "first").textContent).toBe("1982");
    expect(cellOf(first, "last").textContent).toBe("1983");
    expect(cellOf(first, "lyrics").textContent).toBe("Groomed");
    expect(within(cellOf(first, "lyrics")).getByText("Groomed").className).toContain("text-kind-words");
    expect(cellOf(first, "words").textContent).toContain("3 of 9");
    expect((within(cellOf(first, "words")).getByRole("meter").firstElementChild as HTMLElement).style.width).toBe("33%");
    expect(cellOf(first, "sources").textContent).toBe("2");
    expect(cellOf(second, "first").textContent).toBe("—");
    expect(cellOf(second, "lyrics").textContent).toBe("Not yet");
    expect(cellOf(second, "words").textContent).toContain("nothing to document");
    expect(within(second).getByText("not public").className).toContain("text-notpublic");
  });

  it("keeps a long title in its cell: no shrink-0 in the Title cell, and the title ends in an ellipsis", async () => {
    const long = "The Invented Ballad of the Long Road Home and the River Beyond the Northern Valley";
    data!.rows = [song(1, long, { tags: [{ word: "not public", tone: "notpublic" }] })];
    await shown();
    const title = cellOf(rows()[0], "title");
    expect(title.querySelector("[class*=shrink-0]")).toBeNull();
    const link = title.querySelector<HTMLElement>("[data-part=title]")!;
    expect(link.textContent).toBe(long);
    expect(link.className).toContain("truncate");
    expect(link.className).toContain("min-w-0");
    expect(cellOf(rows()[0], "shows").textContent).toBe("0");
  });

  it("opens on the Hunter songs, and offers all works", async () => {
    await shown();
    const kind = screen.getByRole("combobox", { name: "Kind" }) as HTMLSelectElement;
    expect([...kind.options].map((option) => option.textContent)).toEqual(["Hunter songs", "All works"]);
    expect(kind.value).toBe("");
    fireEvent.change(kind, { target: { value: "all" } });
    expect(push).toHaveBeenLastCalledWith("/admin/works?q=invented&works=all", { scroll: false });
    cleanup();
    address = "works=all";
    await shown();
    expect((screen.getByRole("combobox", { name: "Kind" }) as HTMLSelectElement).value).toBe("all");
    expect(screen.getByText("3 works · A to Z")).toBeTruthy();
  });

  it("offers each band group as \"Played by\", and shows the band in force in its tint with ✕ that keeps the search and leaves the page", async () => {
    address = "q=invented&page=2";
    await shown();
    const band = screen.getByRole("combobox", { name: "Played by" }) as HTMLSelectElement;
    expect([...band.options].map((option) => option.textContent)).toEqual([
      "Played by any band",
      "Played by Solo",
      "Played by Roadhog",
      "Played by Comfort",
      "Played by Dinosaurs",
      "Played by Ad Hoc",
      "Played by Guest Appearances",
    ]);
    fireEvent.change(band, { target: { value: "comfort" } });
    expect(push).toHaveBeenLastCalledWith("/admin/works?q=invented&group=comfort", { scroll: false });
    cleanup();
    address = "q=invented&group=comfort";
    await shown();
    const chip = screen.getByRole("link", { name: "Clear the filter: Played by Comfort" });
    expect(chip.getAttribute("href")).toBe("/admin/works?q=invented");
    expect(chip.textContent).toContain("✕");
    expect(chip.className).toContain("band-comfort");
  });

  it("sets \"Words not done\" and \"Lyrics not groomed\" from dashed chips, and clears each with its ✕", async () => {
    address = "q=invented&page=2";
    await shown();
    expect(screen.getByRole("link", { name: "Words not done" }).getAttribute("href")).toBe("/admin/works?q=invented&wordsNotDone=1");
    expect(screen.getByRole("link", { name: "Lyrics not groomed" }).getAttribute("href")).toBe("/admin/works?q=invented&notGroomed=1");
    cleanup();
    address = "q=invented&wordsNotDone=1&notGroomed=1";
    await shown();
    expect(screen.getByRole("link", { name: "Clear the filter: Words not done" }).getAttribute("href")).toBe("/admin/works?q=invented&notGroomed=1");
    expect(screen.getByRole("link", { name: "Clear the filter: Lyrics not groomed" }).getAttribute("href")).toBe("/admin/works?q=invented&wordsNotDone=1");
  });

  it("keeps the sorts and the search box, and keeps the chips when the search changes", async () => {
    address = "wordsNotDone=1&group=roadhog";
    await shown();
    const sort = screen.getByRole("combobox", { name: "Sort by" }) as HTMLSelectElement;
    expect([...sort.options].map((option) => option.textContent)).toEqual(["Name, A to Z", "Name, Z to A", "Recently changed"]);
    expect(sort.value).toBe("name");
    fireEvent.change(sort, { target: { value: "recent" } });
    const last = replace.mock.calls.at(-1)![0] as string;
    expect(last).toContain("sort=recent");
    expect(last).toContain("wordsNotDone=1");
    expect(last).toContain("group=roadhog");
  });

  it("sends the chips, the search and the kind to the list read, and not `at`", async () => {
    address = "q=invented&notPublic=1&sort=name-desc&works=all&group=comfort&wordsNotDone=1&notGroomed=1&at=2";
    await shown();
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "http://test");
    expect(url.pathname).toBe("/api/admin/list");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "invented", notPublic: "1", sort: "name-desc", works: "all", group: "comfort", wordsNotDone: "1", notGroomed: "1", kind: "works",
    });
    expect(screen.getByText("3 works · Z to A")).toBeTruthy();
  });

  it("scrolls to the row of the song last opened and tints it", async () => {
    address = "q=invented&at=3";
    await shown();
    await waitFor(() => expect(scrolled).toEqual(["row-3"]));
    expect(rows()[2].className).toContain("bg-band-selected");
  });
});
