import "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { editSegment, editShowData } from "@/lib/shows/test-objects";
import { ShowEditor } from "./show-editor";

// HSA-533: the show in the record shell. The setlist sits in the list card, one line a row, with
// a segue switch at each row's end; the panel shows "About this show" as six cards, or the
// selected row. Invented data only.

afterEach(cleanup);

// jsdom has no layout: the selected row and the panel scroll into view in a browser only.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
});

const LONG = "An Invented Song With A Title Far Too Long For Any Row Of The Setlist To Hold";

const show = () =>
  editShowData({
    status: "TOOK_PLACE",
    band: { id: 5, label: "Invented Band" },
    sets: [
      {
        id: 20,
        rev: 1,
        position: 1,
        setTypeId: 1,
        setTypeName: "Set",
        band: null,
        incompleteReasonId: null,
        pageText: "",
        publicMark: true,
        lineup: [],
        segments: [
          editSegment({ id: 30, sortKey: "a", number: "1", workId: 4, workTitle: "Song" }),
          editSegment({ id: 31, sortKey: "b", number: "2", workId: 5, workTitle: LONG }),
          editSegment({ id: 32, sortKey: "c", number: "3", workId: 6, workTitle: "Other Song" }),
        ],
      },
    ],
  });

const open = () => render(<ShowEditor show={show()} recent={[]} kept={null} stored={<p>Stored facts</p>} />);

const rowOf = (name: string) => screen.getByRole("article", { name });
const lineOf = (name: string) => rowOf(name).querySelector<HTMLElement>("[data-row-line]")!;
const countLine = () => (document.querySelector("#record-panel [role='region'] p.whitespace-nowrap")?.textContent ?? "").replace(/\s+/g, " ").trim();
const ROW_1 = "Song, row 1, set 1";
const ROW_2 = `${LONG}, row 2, set 1`;
const ROW_3 = "Other Song, row 3, set 1";

describe("the setlist in the list card", () => {
  it("draws each row as one line of a grid, at most 48 px, with ↑ ↓ on the selected row only", () => {
    open();
    for (const name of [ROW_1, ROW_2, ROW_3]) {
      const line = lineOf(name);
      expect(line.className).toContain("grid");
      expect(line.className).toContain("h-11");
      expect(line.className).not.toContain("flex-wrap");
      expect(line.className).toContain("grid-cols-[auto_minmax(0,1fr)_auto_auto]");
    }
    const rowMoves = () => screen.queryAllByRole("button", { name: /^Move (up|down) .*, row \d+, set 1$/ }).map((button) => button.getAttribute("aria-label"));
    expect(rowMoves()).toEqual([]);
    fireEvent.click(rowOf(ROW_2));
    expect(rowMoves()).toEqual([`Move up ${ROW_2}`, `Move down ${ROW_2}`]);
    // The handle stays on every row.
    expect(screen.getAllByTestId("drag-handle")).toHaveLength(3);
  });

  it("toggles a segue with one tap on the switch: only that row is changed, the bar counts 1, and the row is not selected", () => {
    open();
    expect(countLine()).toBe("No unsaved changes");
    const toggle = within(rowOf(ROW_1)).getByRole("switch", { name: `Segue: ${ROW_1} runs into the next segment` });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.focus(toggle);
    fireEvent.click(toggle);
    expect(within(rowOf(ROW_1)).getByRole("switch").getAttribute("aria-checked")).toBe("true");
    expect(within(rowOf(ROW_1)).getByRole("switch").textContent).toBe(">");
    expect(rowOf(ROW_1).dataset.change).toBe("changed");
    expect(rowOf(ROW_2).dataset.change).toBeUndefined();
    expect(rowOf(ROW_3).dataset.change).toBeUndefined();
    expect(countLine()).toBe("1 unsaved change");
    // The panel still shows the show: the switch did not select the row.
    expect(rowOf(ROW_1).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: /About this show/ }).getAttribute("aria-current")).toBe("true");
    expect(document.getElementById("segment-panel-title")).toBeNull();
  });

  it("opens the segment in the panel on a tap on the row, and brings the show back from About this show", () => {
    open();
    fireEvent.click(rowOf(ROW_3));
    expect(rowOf(ROW_3).getAttribute("aria-current")).toBe("true");
    expect(document.getElementById("segment-panel-title")?.textContent).toBe(ROW_3);
    expect(screen.queryByRole("heading", { name: "When and where" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /About this show/ }));
    expect(document.getElementById("segment-panel-title")).toBeNull();
    expect(screen.getByRole("heading", { name: "When and where" })).toBeTruthy();
  });

  it("cuts a long title short in its own cell, with the whole title in its title, and keeps the switch in a cell of its own", () => {
    open();
    const line = lineOf(ROW_2);
    const box = within(line).getByRole("combobox", { name: `Title of ${ROW_2}` });
    expect(box.getAttribute("title")).toBe(LONG);
    expect(box.className).toContain("truncate");
    // The title's cell is the grid's second child; nothing in it keeps its own width.
    const cell = line.children[1] as HTMLElement;
    expect(cell.contains(box)).toBe(true);
    expect(cell.className).toContain("min-w-0");
    expect(cell.querySelector(".shrink-0")).toBeNull();
    expect(cell.getAttribute("style")).toBeNull();
    // The switch is the line's last cell.
    expect(line.lastElementChild?.getAttribute("role")).toBe("switch");
  });
});

describe("About this show", () => {
  it("shows the six cards, with every field of the show in them", () => {
    open();
    const cards = [...document.querySelectorAll("#record-panel [data-card] h2")].map((heading) => heading.textContent);
    expect(cards).toEqual(["When and where", "Bill", "Lineup", "Recordings", "Page text and notes", "Sources · 0"]);
    const card = (title: string) => screen.getByRole("region", { name: title });
    const when = within(card("When and where"));
    for (const label of ["Date", "Date as written (optional)", "Time label", "Scheduled time", "Order on the date", "Status", "Event", "Event kind", "Show type"]) expect(when.getByLabelText(label)).toBeTruthy();
    expect(when.getByRole("button", { name: "Find place" })).toBeTruthy();
    const bill = within(card("Bill"));
    expect(bill.getByLabelText("Billed as")).toBeTruthy();
    expect(bill.getByRole("button", { name: "Find band" })).toBeTruthy();
    expect(bill.getByRole("button", { name: "Add to the bill" })).toBeTruthy();
    const lineup = within(card("Lineup"));
    expect(lineup.getByRole("group", { name: "Did Hunter perform?" })).toBeTruthy();
    expect(within(card("Recordings")).getByRole("button", { name: /Add a recording/ })).toBeTruthy();
    expect(within(card("Page text and notes")).getByRole("checkbox", { name: "Public: readers can see the show" })).toBeTruthy();
    expect(within(card("Sources · 0")).getByText("Old site data")).toBeTruthy();
  });

  it("puts the band and the bill in the list card's header", () => {
    open();
    expect(screen.getByRole("region", { name: /^Invented Band:/ })).toBeTruthy();
  });

  it("leaves no closed group in the show editor", () => {
    open();
    expect(document.querySelector("[data-record-group]")).toBeNull();
    expect(document.querySelector("button[aria-expanded='false'] + p")).toBeNull();
  });
});
