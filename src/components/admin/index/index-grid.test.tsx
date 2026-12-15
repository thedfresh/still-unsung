import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gridTemplate, IndexGrid, ProgressCell, type GridColumn } from "./index-grid";

// HSA-530: the grid of an admin index. The header and every row take one template, so the columns
// line up; numbers are right-aligned in tabular figures; the row last opened is tinted. Invented data.

afterEach(cleanup);

const COLUMNS: GridColumn[] = [
  { key: "name", label: "Name", width: "150px" },
  { key: "place", label: "Place", width: "minmax(0px, 1fr)" },
  { key: "count", label: "Count", width: "80px", numeric: true },
];

const rows = [
  { id: 1, theme: "band-comfort", cells: { name: "First", place: "A hall with a long name", count: 3 } },
  { id: 2, cells: { name: "Second", count: 12 } },
];

describe("IndexGrid", () => {
  it("does not shrink in the index's column, so its rows are never clipped and the index scrolls", () => {
    render(<IndexGrid label="Shows" columns={[{ key: "date", label: "Date", width: "110px" }]} rows={[{ id: 1, cells: { date: "1980" } }]} current={null} />);
    // The card clips (overflow-hidden): a flex item that clips may shrink below its rows (the iPad showed 10 of 50).
    expect(screen.getByRole("table", { name: "Shows" }).className).toContain("shrink-0");
  });

  it("gives the header and every row the same grid template, from the one list of columns", () => {
    render(<IndexGrid label="Things" columns={COLUMNS} rows={rows} current={null} />);
    const lines = within(screen.getByRole("table", { name: "Things" })).getAllByRole("row");
    expect(lines).toHaveLength(3);
    expect(new Set(lines.map((line) => line.style.gridTemplateColumns))).toEqual(new Set([gridTemplate(COLUMNS)]));
    expect(gridTemplate(COLUMNS)).toBe("150px minmax(0px, 1fr) 80px");
  });

  it("names the columns in the header strip and right-aligns the numbers in tabular figures", () => {
    render(<IndexGrid label="Things" columns={COLUMNS} rows={rows} current={null} />);
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "Place", "Count"]);
    const count = screen.getAllByRole("cell").find((cell) => cell.textContent === "12")!;
    expect(count.className).toContain("text-right");
    expect(count.className).toContain("tabular-nums");
    expect(screen.getAllByRole("columnheader")[2].className).toContain("text-right");
  });

  it("with a sort, makes each sortable heading a button with aria-sort and an arrow on the column in force (HSA-548)", () => {
    const onSort = vi.fn();
    render(<IndexGrid label="Things" columns={COLUMNS} rows={rows} current={null} sort={{ key: COLUMNS[0].key, dir: "desc", keys: [COLUMNS[0].key, COLUMNS[1].key], onSort }} />);
    const [first, second, third] = screen.getAllByRole("columnheader");
    expect(first.getAttribute("aria-sort")).toBe("descending");
    expect(first.textContent).toBe(`${COLUMNS[0].label}↓`);
    expect(second.getAttribute("aria-sort")).toBe("none");
    expect(second.textContent).toBe(COLUMNS[1].label);
    // A column not in `keys` is a plain heading.
    expect(third.getAttribute("aria-sort")).toBeNull();
    expect(within(third).queryByRole("button")).toBeNull();
    fireEvent.click(within(second).getByRole("button", { name: COLUMNS[1].label }));
    expect(onSort).toHaveBeenCalledWith(COLUMNS[1].key);
  });

  it("tints the row last opened in its band's colour, and gives each row the id the scroll finds", () => {
    render(<IndexGrid label="Things" columns={COLUMNS} rows={rows} current={1} />);
    const first = document.getElementById("row-1")!;
    expect(first.className).toContain("band-comfort");
    expect(first.className).toContain("bg-band-selected");
    expect(first.dataset.current).toBe("true");
    expect(document.getElementById("row-2")!.className).not.toContain("bg-band-selected");
  });
});

describe("ProgressCell", () => {
  it("shows \"3 of 16\" and a bar at about 19%", () => {
    render(<ProgressCell done={3} of={16} label="Words documented" />);
    const meter = screen.getByRole("meter", { name: "Words documented" });
    expect(meter.getAttribute("aria-valuetext")).toBe("3 of 16");
    expect((meter.firstElementChild as HTMLElement).style.width).toBe("19%");
    expect(screen.getByText("3 of 16")).toBeTruthy();
  });

  it("shows a dash, and no bar, when there is nothing to document", () => {
    render(<ProgressCell done={0} of={0} label="Words documented" />);
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.getByText("nothing to document")).toBeTruthy();
  });
});
