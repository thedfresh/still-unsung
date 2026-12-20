import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IslandKind } from "@/components/ui/island";
import { InstantTable, type InstantTableProps } from "@/components/ui/list/instant-table";
import { PerformanceTable } from "@/components/ui/song/performance-table";
import type { PublicPerformance, PublicShowLabel } from "@/lib/data/public/work-types";
import { hydrateIslands } from "@/public-server/browser/hydrate";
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
    { [kind]: `/_public/islands/${kind}.abc.js` },
  );
  document.body.innerHTML = `<main>${html}</main>`;
}

/** Hydrate the islands of a kind, and fail on any hydration error. */
async function start<P extends object>(kind: IslandKind, Component: ComponentType<P>): Promise<void> {
  const errors = vi.spyOn(console, "error");
  let started = 0;
  await act(async () => void (started = hydrateIslands(kind, Component)));
  expect(started).toBe(1);
  expect(errors).not.toHaveBeenCalled();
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
  tabs: { param: "wrote", label: "Who wrote it", options: [{ value: "", label: "All" }, { value: "words", label: "Words" }, { value: "music", label: "Music" }] },
  serverFields: [{ name: "sang", label: "Who sang it" }],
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
    expect(within(root as HTMLElement).getByRole("link", { name: "Words" }).getAttribute("href")).toBe("/songs?q=beta&wrote=words");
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
    fireEvent.click(screen.getByRole("link", { name: "Words" }));
    await act(async () => void vi.runAllTimers());
    expect(firstCells()).toEqual(["Alpha Song", "Gamma Song"]);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Setlists/ })).getByRole("button"));
    expect(firstCells()).toEqual(["Alpha Song", "Gamma Song"]);
    expect(window.location.search).toBe("?wrote=words&sort=plays&dir=desc");
    // No request: the rows only hide and move.
    expect(pageLoads.assign).not.toHaveBeenCalled();
    expect(pageLoads.replace).not.toHaveBeenCalled();
  });

  it("reads a server box again from the server: the browser loads the address with the box's name", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs?q=alpha");
    await start("instant-table", InstantTable);
    fireEvent.change(screen.getByLabelText("Who sang it"), { target: { value: "Jane" } });
    await act(async () => void vi.runAllTimers());
    expect(pageLoads.replace).toHaveBeenCalledWith("/songs?q=alpha&sang=Jane");
  });
});

const date = { dateYear: 1980, dateMonth: 1, dateDay: 1, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" as const };

function play(id: number, venue: string, band: string, gap: number | null, kind = "played"): PublicPerformance {
  const show: PublicShowLabel = { id, slug: `show-${id}`, date: { ...date, dateMonth: id }, placeName: venue, placeLine: [{ name: venue, slug: null }], placeCertainty: "CONFIRMED", timeText: null };
  return { show, segmentId: id * 10, before: null, after: { title: "Next Song", href: "/songs/next-song" }, gap, kind, mark: null, band: { name: band, slug: null }, showBand: null, set: "Set 1" };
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
    await serverPage("performance-table", PerformanceTable, TABLE, "/songs/invented");
    await start("performance-table", PerformanceTable);
    const venues = () => [...document.querySelectorAll("tbody tr")].map((row) => /Hall [ABC]/.exec(row.textContent ?? "")?.[0]);
    expect(venues()).toEqual(["Hall C", "Hall A", "Hall B"]);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Venue/ })).getByRole("button"));
    expect(venues()).toEqual(["Hall A", "Hall B", "Hall C"]);
    expect(window.location.search).toBe("?sort=venue&dir=asc");
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Gap/ })).getByRole("button"));
    expect(venues()[0]).toBe("Hall B");
    expect(pageLoads.assign).not.toHaveBeenCalled();
  });
});
