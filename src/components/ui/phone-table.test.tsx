import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DataTable, type DataColumn } from "./data-table";
import { PhoneLine } from "./list/instant-parts";

afterEach(cleanup);

// The phone layout of the Songs and Places lists (HSA-658). The widths are checked in the browser;
// here, which cells hide, what the second line holds, and that other tables do not change.
const columns: DataColumn[] = [
  { key: "name", label: "Song", phone: "name" },
  { key: "plays", label: "Setlists", align: "end", phone: "count" },
  { key: "first", label: "First", phone: "hidden" },
];

describe("DataTable phone layout", () => {
  it("hides the date columns on a phone and draws the second line there only", () => {
    const rows = [{ key: "1", cells: { name: "Invented Song", plays: 3, first: "1976" }, phoneLine: <PhoneLine line={[{ text: "1976" }]} /> }];
    const { container } = render(<DataTable caption="Songs" columns={columns} rows={rows} layout="scroll" />);
    const tds = container.querySelectorAll("tbody td");
    expect(tds).toHaveLength(4);
    expect(tds[2].className).toContain("max-sm:hidden");
    expect(tds[3].className).toContain("sm:hidden");
    expect(tds[3].textContent).toBe("1976");
    // The headings stay: they are the sort controls.
    expect(container.querySelectorAll("thead th")).toHaveLength(3);
  });

  it("leaves a table with no phone columns, and a stacked table, as they were", () => {
    const plain: DataColumn[] = columns.map((column) => ({ key: column.key, label: column.label, align: column.align }));
    const rows = [{ key: "1", cells: { name: "Invented Song", plays: 3, first: "1976" } }];
    const scroll = render(<DataTable caption="Songs" columns={plain} rows={rows} layout="scroll" />).container;
    expect(scroll.querySelector("tbody tr")?.className).toBe("");
    expect(scroll.querySelector("table")?.className).not.toContain("max-sm:block");
    cleanup();
    const stack = render(<DataTable caption="Songs" columns={columns} rows={rows} />).container;
    expect(stack.querySelector("table")?.className).toContain("stack-table");
    expect(stack.querySelectorAll("tbody td")).toHaveLength(3);
  });
});

describe("DataTable scroll box", () => {
  it("has a name and no tabindex, so Back keeps the reader's place on iOS (HSA-662)", () => {
    const { getByRole } = render(<DataTable caption="Songs" columns={columns} rows={[]} layout="scroll" />);
    expect(getByRole("region", { name: "Songs" }).hasAttribute("tabindex")).toBe(false);
  });
});

describe("PhoneLine", () => {
  it("says what each date is to a screen reader and hides the separator", () => {
    const { container } = render(<PhoneLine line={[{ text: "1976", lead: "First documented" }, { text: " – ", sep: true }, { text: "2015-06-18", lead: "Last documented" }]} />);
    expect(container.querySelectorAll(".sr-only").length).toBe(2);
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe(" – ");
  });
});
