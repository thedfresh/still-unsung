import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IslandKind } from "@/components/ui/island";
import { InstantTable, type InstantTableProps } from "@/components/ui/list/instant-table";
import { PerformanceTable } from "@/components/ui/song/performance-table";
import type { PublicPerformance, PublicShowLabel } from "@/lib/data/public/work-types";
import { startIsland as start } from "@/public-server/browser/island-test-page";
import { pageLoads } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// The song list's instant table and the song page's performances table as islands of the plain
// server (HSA-609): drawn whole with no script (every row, the sort and search forms), then
// hydrated from their JSON props with no hydration error. Then the list filters as you type and
// the table sorts in place, each writing the address. The island code reads the plain-browser
// router parts and link, as `npm run build:public` builds it. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(pageLoads, "assign").mockImplementation(() => {});
  vi.spyOn(pageLoads, "replace").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Put the HTML the plain server sends for one island at `address` in the document. */
async function serverPage<P extends object>(kind: IslandKind, Component: ComponentType<P>, props: P, address: string): Promise<void> {
  const Island = island(kind, Component);
  window.history.replaceState(null, "", address);
  const html = await inRequest(
    new URL(`http://localhost${address}`),
    new Headers(),
    async () => {
      const { prelude } = await prerenderToNodeStream(<Island {...props} />);
      let text = "";
      for await (const chunk of prelude) text += chunk;
      return text;
    },
    { [kind]: [`/_public/islands/${kind}.abc.js`] },
  );
  document.body.innerHTML = `<main>${html}</main>`;
}

/** The text of each shown body row's first cell, top to bottom. */
function firstCells(): string[] {
  return within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .filter((row) => !row.hidden)
    .map((row) => row.querySelector("td, th")?.textContent ?? "");
}

const song = (id: number, title: string, plays: number, wrote: string) => ({
  key: String(id),
  names: [title],
  tab: wrote,
  cells: { title: [{ text: title, href: `/songs/song-${id}` }], plays },
  values: { title: id, plays },
});

const LIST: InstantTableProps = {
  path: "/songs",
  caption: "Invented songs",
  searchLabel: "Find a song",
  columns: [
    { key: "title", label: "Song", firstDir: "asc" },
    { key: "plays", label: "Setlists", firstDir: "desc", align: "end" },
  ],
  rows: [song(0, "Alpha Song", 3, "words"), song(1, "Beta Song", 9, "music"), song(2, "Gamma Song", 1, "words")],
  defaults: { sort: "title", dir: "asc" },
  tabs: { param: "wrote", label: "Written by", options: [{ value: "", label: "All" }, { value: "words", label: "Words" }, { value: "music", label: "Music" }] },
  picks: [{ name: "sang", label: "Sung by", find: "Find a singer", options: [{ value: "jane-singer", label: "Jane Singer" }, { value: "sam-other", label: "Sam Other" }] }],
  noun: ["song", "songs"],
};

describe("the instant table island (the song list)", () => {
  it("is drawn with every row, a plain GET form and its props, and the address's search applied", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs?q=beta");
    const root = document.querySelector('[data-island="instant-table"]')!;
    expect(JSON.parse(root.nextElementSibling?.textContent ?? "")).toEqual(LIST);
    expect(document.querySelector('script[type="module"]')?.getAttribute("src")).toBe("/_public/islands/instant-table.abc.js");
    // Every row is in the HTML; the address's search hides the others.
    expect(root.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(firstCells()).toEqual(["Beta Song"]);
    const form = root.querySelector("form")!;
    expect([form.getAttribute("action"), form.getAttribute("method")]).toEqual(["/songs", "get"]);
    expect((document.getElementById("songs-search") as HTMLInputElement).value).toBe("beta");
    // With no script, a select stands in for each pill, in the same form.
    // A browser with scripts keeps the content of `<noscript>` as text: read it as HTML.
    const plain = new DOMParser().parseFromString(form.querySelector("noscript")?.textContent ?? "", "text/html");
    expect([...plain.querySelectorAll("select")].map((select) => select.getAttribute("name"))).toEqual(["wrote", "sang", "sort", "dir"]);
    expect([...plain.querySelectorAll('select[name="sang"] option')].map((option) => option.getAttribute("value"))).toEqual(["", "jane-singer", "sam-other"]);
  });

  it("starts with no hydration error, then filters as you type, switches tabs and sorts in place, and writes the address", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs");
    await start("instant-table", InstantTable);
    expect(firstCells()).toEqual(["Alpha Song", "Beta Song", "Gamma Song"]);
    fireEvent.change(screen.getByLabelText("Find a song"), { target: { value: "gam" } });
    await act(async () => void vi.runAllTimers());
    expect(firstCells()).toEqual(["Gamma Song"]);
    expect(screen.getByRole("status").textContent).toBe("1 of 3 songs");
    expect(window.location.search).toBe("?q=gam");
    fireEvent.change(screen.getByLabelText("Find a song"), { target: { value: "" } });
    // "Written by" opens a panel of choices: one applies at once, and Done closes the panel.
    fireEvent.click(screen.getByRole("button", { name: "Written by" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Written by" })).getByRole("radio", { name: "Words" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await act(async () => void vi.runAllTimers());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Written by: Words" }).getAttribute("aria-expanded")).toBe("false");
    expect(firstCells()).toEqual(["Alpha Song", "Gamma Song"]);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Setlists/ })).getByRole("button"));
    expect(firstCells()).toEqual(["Alpha Song", "Gamma Song"]);
    expect(window.location.search).toBe("?wrote=words&sort=plays&dir=desc");
    // No request: the rows only hide and move.
    expect(pageLoads.assign).not.toHaveBeenCalled();
    expect(pageLoads.replace).not.toHaveBeenCalled();
  });

  it("picks a name from a list that narrows as you type: the browser loads the address with the name's value", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs?q=alpha");
    await start("instant-table", InstantTable);
    fireEvent.click(screen.getByRole("button", { name: "Sung by" }));
    const panel = within(screen.getByRole("dialog", { name: "Sung by" }));
    const box = panel.getByRole("combobox", { name: "Find a singer" });
    fireEvent.focus(box);
    // The whole list shows before any text.
    expect(panel.getAllByRole("option").map((option) => option.textContent)).toEqual(["Jane Singer", "Sam Other"]);
    fireEvent.change(box, { target: { value: "sam" } });
    expect(panel.getAllByRole("option").map((option) => option.textContent)).toEqual(["Sam Other"]);
    fireEvent.click(panel.getByRole("option", { name: "Sam Other" }));
    expect(pageLoads.replace).toHaveBeenCalledWith("/songs?q=alpha&sang=sam-other");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("names the pick on its pill, and clears it with the button beside the pill", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs?sang=jane-singer");
    await start("instant-table", InstantTable);
    expect(screen.getByRole("button", { name: "Sung by: Jane Singer" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear Sung by" }));
    expect(pageLoads.replace).toHaveBeenCalledWith("/songs");
  });

  it("shows no pick for a value that is not one of the pill's names", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs?sang=Jane");
    await start("instant-table", InstantTable);
    expect(screen.getByRole("button", { name: "Sung by" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear Sung by" })).toBeNull();
  });
});

const date = { dateYear: 1980, dateMonth: 1, dateDay: 1, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" as const };

function play(id: number, venue: string, band: string, gap: number | null, kind = "played"): PublicPerformance {
  const show: PublicShowLabel = { id, slug: `show-${id}`, date: { ...date, dateMonth: id }, placeName: venue, placeLine: [{ name: venue, slug: null }], placeCertainty: "CONFIRMED", timeText: null };
  return { show, segmentId: id * 10, before: null, after: { title: "Next Song", href: "/songs/next-song" }, gap, kind, showKind: null, hasRecording: false, mark: null, band: { name: band, slug: null }, showBand: null, set: "Set 1" };
}

/** Three invented plays in the show order; the second is a soundcheck. */
const PLAYS = [play(1, "Hall C", "Zed Band", null), play(2, "Hall A", "Alpha Band", null, "soundcheck"), play(3, "Hall B", "Middle Band", 4)];
const TABLE = { rows: PLAYS, anchor: "performances-section" };

describe("the performances table island (the song page)", () => {
  it("is drawn whole in the address's sort, with the no-script sort form and plain data as props", async () => {
    await serverPage("performance-table", PerformanceTable, TABLE, "/songs/invented?sort=band&dir=asc");
    const root = document.querySelector('[data-island="performance-table"]')!;
    expect(JSON.parse(root.nextElementSibling?.textContent ?? "")).toEqual(TABLE);
    expect(root.querySelectorAll("tbody tr")).toHaveLength(3);
    expect([...root.querySelectorAll("tbody tr")].map((row) => row.textContent)).toEqual([expect.stringContaining("Alpha Band"), expect.stringContaining("Middle Band"), expect.stringContaining("Zed Band")]);
    expect(root.querySelector("form")?.getAttribute("action")).toBe("/songs/invented#performances-section");
    expect(root.querySelector('a[href="/songs/next-song"]')).not.toBeNull();
  });

  it("starts with no hydration error and sorts in place by a heading, writing the address", async () => {
    // Six rows: a song with fewer has no Gap column (HSA-664).
    const six = { ...TABLE, rows: [...PLAYS, play(4, "Hall D", "Zed Band", 1), play(5, "Hall E", "Zed Band", 0), play(6, "Hall F", "Zed Band", 2)] };
    await serverPage("performance-table", PerformanceTable, six, "/songs/invented");
    await start("performance-table", PerformanceTable);
    const venues = () => [...document.querySelectorAll("tbody tr")].map((row) => /Hall [A-F]/.exec(row.textContent ?? "")?.[0]);
    expect(venues()).toEqual(["Hall C", "Hall A", "Hall B", "Hall D", "Hall E", "Hall F"]);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Venue/ })).getByRole("button"));
    expect(venues()).toEqual(["Hall A", "Hall B", "Hall C", "Hall D", "Hall E", "Hall F"]);
    expect(window.location.search).toBe("?sort=venue&dir=asc");
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Gap/ })).getByRole("button"));
    expect(venues()[0]).toBe("Hall B");
    expect(pageLoads.assign).not.toHaveBeenCalled();
  });
});
