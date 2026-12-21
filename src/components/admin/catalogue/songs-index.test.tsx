import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gridTemplate } from "@/components/admin/index/index-grid";
import type { ListPaneData, ListPaneRow } from "@/lib/entity-lists";
import { stubIndexRead } from "@/components/admin/index/stub-index-read";
import { SONG_COLUMNS, SongsIndex } from "./songs-index";

// HSA-531 and HSA-548: the song list on the index grid. One grid of every work with one template,
// the chips (the kind, "Played by <band>", "Words not done", "Lyrics not groomed", Public,
// "Recently changed") and the count. The search, the chips and the headings filter and sort the
// grid in the browser, with no new read; the address keeps them. What each chip keeps agrees with
// the server's filters (tests/db/admin-list-filters.test.ts). Invented data only. The list read is
// the real hook on a stubbed global fetch, so a test sees the address it asks for.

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
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />, useLinkStatus: () => ({ pending: false }) }));

const song = (id: number, name: string, over: Partial<ListPaneRow> = {}, grid: Partial<ListPaneRow["grid"]> = {}): ListPaneRow => ({
  id,
  name,
  shows: 0,
  tags: [],
  song: { first: null, last: null, lyricsGroomed: false, words: { done: 0, of: 0 }, citations: 0 },
  ...over,
  grid: { names: [name], changed: id, hidden: false, song: true, playedBy: [], wordsLeft: false, wordsLeftBy: [], ...grid },
});

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
  stubIndexRead(fetchMock, () => data, scrolled);
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  address = "q=invented";
  data = { rows: [song(1, "Invented Alpha"), song(2, "The Invented Beta"), song(3, "Invented Gamma")], total: 3, types: null, deleted: null };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Render the list and wait until its first read has filled it. */
async function shown() {
  render(<SongsIndex />);
  await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
}
const rows = () => screen.queryAllByRole("row").filter((line) => line.id.startsWith("row-"));
const titles = () => rows().map((line) => line.querySelector("a")?.textContent);
const cellOf = (line: HTMLElement, column: string) => within(line).getAllByRole("cell")[SONG_COLUMNS.findIndex((c) => c.key === column)];
const count = (text: string) => screen.getAllByRole("status").some((line) => line.textContent === text);
const addressNow = () => new URLSearchParams(window.location.search).toString();
const heading = (name: string) => screen.getAllByRole("columnheader").find((cell) => cell.textContent?.replace(/[↑↓]/, "") === name)!;

describe("SongsIndex", () => {
  it("lists each song as one row with one link to its editor that keeps the search, and the count", async () => {
    await shown();
    expect(rows().map((line) => line.querySelector("a")?.getAttribute("href"))).toEqual(["/admin/works/1?q=invented", "/admin/works/2?q=invented", "/admin/works/3?q=invented"]);
    expect(rows().map((line) => line.querySelectorAll("a").length)).toEqual([1, 1, 1]);
    expect(screen.getByRole("heading", { level: 1, name: "Songs" })).toBeTruthy();
    expect(count("3 songs")).toBe(true);
  });

  it("gives the header and every row the one template of the song columns", async () => {
    await shown();
    const lines = within(screen.getByRole("table", { name: "Songs" })).getAllByRole("row");
    expect(lines).toHaveLength(4);
    expect(new Set(lines.map((line) => line.style.gridTemplateColumns))).toEqual(new Set([gridTemplate(SONG_COLUMNS)]));
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent?.replace(/[↑↓]/, ""))).toEqual(["Title", "Shows", "First", "Last", "Lyrics", "Words sung, documented", "Sources"]);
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

  it("opens on the Hunter songs, and offers all works in the page", async () => {
    data!.rows = [song(1, "Invented Alpha"), song(2, "Invented Poem", {}, { song: false })];
    await shown();
    expect(titles()).toEqual(["Invented Alpha"]);
    const kind = screen.getByRole("combobox", { name: "Kind" }) as HTMLSelectElement;
    expect([...kind.options].map((option) => option.textContent)).toEqual(["Hunter songs", "All works"]);
    expect(kind.value).toBe("");
    fireEvent.change(kind, { target: { value: "all" } });
    expect(titles()).toEqual(["Invented Alpha", "Invented Poem"]);
    expect(push).not.toHaveBeenCalled();
    expect(addressNow()).toBe("q=invented&works=all");
    expect((screen.getByRole("combobox", { name: "Kind" }) as HTMLSelectElement).value).toBe("all");
    expect(count("2 works")).toBe(true);
  });

  it("offers each band group as \"Played by\", and shows the band in force in its tint with ✕ that keeps the search", async () => {
    data!.rows = [song(1, "Invented Alpha", {}, { playedBy: ["comfort"] }), song(2, "The Invented Beta"), song(3, "Invented Gamma", {}, { playedBy: ["comfort", "roadhog"] })];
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
    expect(titles()).toEqual(["Invented Alpha", "Invented Gamma"]);
    const chip = screen.getByRole("link", { name: "Clear the filter: Played by Comfort" });
    expect(chip.getAttribute("href")).toBe("/admin/works?q=invented");
    expect(chip.textContent).toContain("✕");
    expect(chip.className).toContain("band-comfort");
  });

  it("\"Words not done\" with a band counts only that band's segments; \"Lyrics not groomed\" reads the mark", async () => {
    data!.rows = [
      song(1, "Invented Alpha", {}, { playedBy: ["comfort", "roadhog"], wordsLeft: true, wordsLeftBy: ["roadhog"] }),
      song(2, "The Invented Beta", { song: { first: null, last: null, lyricsGroomed: true, words: { done: 0, of: 0 }, citations: 0 } }, { playedBy: ["comfort"], wordsLeft: true, wordsLeftBy: ["comfort"] }),
      song(3, "Invented Gamma", {}, { playedBy: ["comfort"] }),
    ];
    address = "q=invented&group=comfort";
    await shown();
    expect(screen.getByRole("link", { name: "Words not done" }).getAttribute("href")).toBe("/admin/works?q=invented&group=comfort&wordsNotDone=1");
    fireEvent.click(screen.getByRole("link", { name: "Words not done" }));
    expect(titles()).toEqual(["The Invented Beta"]);
    fireEvent.click(screen.getByRole("link", { name: "Clear the filter: Played by Comfort" }));
    expect(titles()).toEqual(["Invented Alpha", "The Invented Beta"]);
    fireEvent.click(screen.getByRole("link", { name: "Lyrics not groomed" }));
    expect(titles()).toEqual(["Invented Alpha"]);
    expect(screen.getByRole("link", { name: "Clear the filter: Words not done" }).getAttribute("href")).toBe("/admin/works?q=invented&notGroomed=1");
    expect(screen.getByRole("link", { name: "Clear the filter: Lyrics not groomed" }).getAttribute("href")).toBe("/admin/works?q=invented&wordsNotDone=1");
  });

  it("sorts by each heading both ways, keeps the chips, and has no Sort menu", async () => {
    data!.rows = [song(1, "Invented Alpha", { shows: 2 }), song(2, "The Invented Beta", { shows: 5 }), song(3, "Invented Gamma", { shows: 1 })];
    address = "q=invented&notGroomed=1";
    await shown();
    expect(screen.queryByRole("combobox", { name: "Sort by" })).toBeNull();
    // "The Invented Beta" sorts under I: the one name sort.
    expect(titles()).toEqual(["Invented Alpha", "The Invented Beta", "Invented Gamma"]);
    fireEvent.click(within(heading("Title")).getByRole("button"));
    expect(titles()).toEqual(["Invented Gamma", "The Invented Beta", "Invented Alpha"]);
    expect(heading("Title").getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(within(heading("Shows")).getByRole("button"));
    expect(titles()).toEqual(["The Invented Beta", "Invented Alpha", "Invented Gamma"]);
    expect(addressNow()).toBe("q=invented&sort=shows&notGroomed=1");
  });

  it("reads every work once: no search, chip, sort nor `at` goes to the list read", async () => {
    address = "q=invented&notPublic=1&sort=name-desc&works=all&group=comfort&wordsNotDone=1&notGroomed=1&at=2";
    await shown();
    const url = new URL(fetchMock.mock.calls[0]![0] as string, "http://test");
    expect(url.pathname).toBe("/api/admin/list");
    expect(Object.fromEntries(url.searchParams)).toEqual({ kind: "works" });
  });

  it("scrolls to the row of the song last opened and tints it", async () => {
    address = "q=invented&at=3";
    await shown();
    await waitFor(() => expect(scrolled).toEqual(["row-3"]));
    expect(rows()[2].className).toContain("bg-band-selected");
  });
});
