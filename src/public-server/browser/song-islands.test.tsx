import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IslandKind } from "@/components/ui/island";
import { InstantTable, type InstantTableProps } from "@/components/ui/list/instant-table";
import { startIsland as start } from "@/public-server/browser/island-test-page";
import { pageLoads } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// The song list's instant table as an island of the plain server (HSA-609): drawn whole with no
// script (every row, the sort and search forms), then hydrated from its JSON props with no
// hydration error. Then the list filters as you type and the table sorts in place, each writing
// the address. The island code reads the plain-browser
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
  cells: { title: [{ text: title, href: `/songs/song-${id}` }], wrote: [{ text: wrote }], plays },
  values: { title: id, wrote: id, plays },
});

const LIST: InstantTableProps = {
  path: "/songs",
  caption: "Invented songs",
  searchLabel: "Find a song",
  columns: [
    { key: "title", label: "Song", firstDir: "asc" },
    { key: "wrote", label: "Written by", firstDir: "asc" },
    { key: "plays", label: "Setlists", firstDir: "desc", align: "end" },
  ],
  rows: [song(0, "Alpha Song", 3, "Ames"), song(1, "Beta Song", 9, "Bloom"), song(2, "Gamma Song", 1, "Cruz")],
  defaults: { sort: "title", dir: "asc" },
  picks: [
    { name: "wrote", label: "Written by", find: "Find a writer", options: [{ value: "ada-ames", label: "Ada Ames" }] },
    { name: "sang", label: "Sung by", find: "Find a singer", options: [{ value: "jane-singer", label: "Jane Singer" }, { value: "sam-other", label: "Sam Other" }] },
  ],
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

  it("starts with no hydration error, then filters as you type and sorts in place by every column, and writes the address", async () => {
    await serverPage("instant-table", InstantTable, LIST, "/songs");
    await start("instant-table", InstantTable);
    expect(firstCells()).toEqual(["Alpha Song", "Beta Song", "Gamma Song"]);
    fireEvent.change(screen.getByLabelText("Find a song"), { target: { value: "gam" } });
    await act(async () => void vi.runAllTimers());
    expect(firstCells()).toEqual(["Gamma Song"]);
    expect(screen.getByRole("status").textContent).toBe("1 of 3 songs");
    expect(window.location.search).toBe("?q=gam");
    fireEvent.change(screen.getByLabelText("Find a song"), { target: { value: "" } });
    await act(async () => void vi.runAllTimers());
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Setlists/ })).getByRole("button"));
    expect(firstCells()).toEqual(["Beta Song", "Alpha Song", "Gamma Song"]);
    expect(window.location.search).toBe("?sort=plays&dir=desc");
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Written by/ })).getByRole("button"));
    expect(firstCells()).toEqual(["Alpha Song", "Beta Song", "Gamma Song"]);
    expect(window.location.search).toBe("?sort=wrote&dir=asc");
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

  it("clears a quick choice with the writer it stands in for, so clearing a writer turns no choice on (HSA-682)", async () => {
    const choices = { name: "group", label: "Who wrote it", on: null, clears: ["wrote"], options: [{ value: "hunter", label: "Hunter", count: 1 }] };
    await serverPage("instant-table", InstantTable, { ...LIST, choices }, "/songs?group=hunter&wrote=ada-ames&sang=sam-other");
    await start("instant-table", InstantTable);
    fireEvent.click(screen.getByRole("button", { name: "Clear Written by" }));
    expect(pageLoads.replace).toHaveBeenCalledWith("/songs?sang=sam-other");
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
