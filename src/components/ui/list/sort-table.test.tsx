import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SortScope, SortTable, type SortColumn, type SortRow } from "./sort-table";

// The address the page opened at: the tests set it before each render.
let address = "";
vi.mock("next/navigation", () => ({ usePathname: () => "/songs/invented", useSearchParams: () => new URLSearchParams(address) }));

afterEach(cleanup);
beforeEach(() => {
  address = "";
  window.history.replaceState(null, "", "/songs/invented#performances-section");
});

// Invented rows: three shows in date order; the second is a soundcheck, so it is muted.
const COLUMNS: SortColumn[] = [
  { key: "date", label: "Date", firstDir: "asc" },
  { key: "band", label: "Band", firstDir: "asc" },
  { key: "gap", label: "Gap", firstDir: "desc", align: "end" },
];
const DEFAULTS = { sort: "date", dir: "asc" } as const;
const ROWS: SortRow[] = [
  { key: "first", cells: { date: "1980-01-01", band: "Zed Band", gap: "—" }, values: { date: 0, band: 1, gap: null } },
  { key: "check", cells: { date: "1980-02-01", band: "Alpha Band", gap: "—" }, values: { date: 1, band: 0, gap: null }, muted: true },
  { key: "second", cells: { date: "1980-03-01", band: "Alpha Band", gap: "4" }, values: { date: 2, band: 0, gap: 4 } },
];

/** The first cell of each body row, top to bottom. */
function dates(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("td")?.textContent ?? "");
}

function heading(name: string): HTMLElement {
  return within(screen.getByRole("columnheader", { name: new RegExp(name) })).getByRole("button");
}

describe("SortTable (HSA-557)", () => {
  it("shows the table's own order first, and sorts by a heading in the page, with ties in the own order", () => {
    render(<SortTable caption="Invented plays" columns={COLUMNS} defaults={DEFAULTS} anchor="performances-section" rows={ROWS} />);
    const table = screen.getByRole("table");
    expect(dates(table)).toEqual(["1980-01-01", "1980-02-01", "1980-03-01"]);
    fireEvent.click(heading("Band"));
    expect(dates(table)).toEqual(["1980-02-01", "1980-03-01", "1980-01-01"]);
    expect(screen.getByRole("columnheader", { name: /Band/ }).getAttribute("aria-sort")).toBe("ascending");
    expect(window.location.search).toBe("?sort=band&dir=asc");
    expect(window.location.hash).toBe("#performances-section");
  });

  it("reverses on a second tap; a number sorts high first, and a row with no value stays last", () => {
    render(<SortTable caption="Invented plays" columns={COLUMNS} defaults={DEFAULTS} anchor="performances-section" rows={ROWS} />);
    const table = screen.getByRole("table");
    fireEvent.click(heading("Gap"));
    expect(dates(table)).toEqual(["1980-03-01", "1980-01-01", "1980-02-01"]);
    fireEvent.click(heading("Gap"));
    expect(dates(table)).toEqual(["1980-03-01", "1980-01-01", "1980-02-01"]);
    expect(window.location.search).toBe("?sort=gap&dir=asc");
    fireEvent.click(heading("Date"));
    expect(window.location.search).toBe("");
  });

  it("keeps a muted row muted wherever it sorts to", () => {
    render(<SortTable caption="Invented plays" columns={COLUMNS} defaults={DEFAULTS} anchor="performances-section" rows={ROWS} />);
    fireEvent.click(heading("Band"));
    const muted = screen.getAllByRole("row").filter((row) => row.getAttribute("data-muted"));
    expect(muted.map((row) => row.querySelector("td")?.textContent)).toEqual(["1980-02-01"]);
  });

  it("opens at the sort the address names, and reads an old page address as the whole table", () => {
    address = "sort=gap&page=2";
    render(<SortTable caption="Invented plays" columns={COLUMNS} defaults={DEFAULTS} anchor="performances-section" rows={ROWS} />);
    expect(dates(screen.getByRole("table"))).toEqual(["1980-03-01", "1980-01-01", "1980-02-01"]);
    expect(screen.getByRole("columnheader", { name: /Gap/ }).getAttribute("aria-sort")).toBe("descending");
  });

  it("has a no-script sort form that keeps the page's other parameters and comes back to the section", () => {
    address = "view=complete";
    const { container } = render(<SortTable caption="Invented plays" columns={COLUMNS} defaults={DEFAULTS} anchor="setlist" rows={ROWS} />);
    const form = container.querySelector("form");
    expect(form?.getAttribute("action")).toBe("/songs/invented#setlist");
    expect(form?.getAttribute("method")).toBe("get");
    expect([...(form?.querySelectorAll("input[type=hidden]") ?? [])].map((input) => [input.getAttribute("name"), input.getAttribute("value")])).toEqual([["view", "complete"]]);
  });

  it("sorts every table inside a scope together, with one line of controls", () => {
    const later: SortRow[] = [
      { key: "a", cells: { date: "1981-01-01", band: "Zed Band", gap: "1" }, values: { date: 0, band: 1, gap: 1 } },
      { key: "b", cells: { date: "1981-02-01", band: "Alpha Band", gap: "2" }, values: { date: 1, band: 0, gap: 2 } },
    ];
    const { container } = render(
      <SortScope columns={COLUMNS} defaults={DEFAULTS} anchor="setlist">
        <SortTable caption="Set 1" columns={COLUMNS} defaults={DEFAULTS} anchor="setlist" rows={ROWS} />
        <SortTable caption="Set 2" columns={COLUMNS} defaults={DEFAULTS} anchor="setlist" rows={later} />
      </SortScope>,
    );
    expect(container.querySelectorAll("form")).toHaveLength(1);
    const [one, two] = screen.getAllByRole("table");
    fireEvent.click(within(one).getByRole("button", { name: /Band/ }));
    expect(dates(one)).toEqual(["1980-02-01", "1980-03-01", "1980-01-01"]);
    expect(dates(two)).toEqual(["1981-02-01", "1981-01-01"]);
  });
});
