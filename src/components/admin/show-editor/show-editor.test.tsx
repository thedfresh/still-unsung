import "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { editSegment, editShowOfRows } from "@/lib/shows/test-objects";
import { HISTORY_ID } from "./history-drawer";
import { RowTags } from "./row-chips";
import { countLine, openShow, rowOf } from "./show-editor-screen";

// HSA-533: the show in the record shell. The setlist sits in the list card, one line a row, with
// a segue switch at each row's end; the panel shows "About this show" as seven cards, or the
// selected row. Invented data only.

afterEach(cleanup);

// jsdom has no layout: the selected row and the panel scroll into view in a browser only.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
});

const LONG = "An Invented Song With A Title Far Too Long For Any Row Of The Setlist To Hold";

const open = () =>
  openShow(
    editShowOfRows("TOOK_PLACE", [
      editSegment({ id: 30, sortKey: "a", number: "1", workId: 4, workTitle: "Song" }),
      editSegment({ id: 31, sortKey: "b", number: "2", workId: 5, workTitle: LONG }),
      editSegment({ id: 32, sortKey: "c", number: "3", workId: 6, workTitle: "Other Song" }),
    ]),
  );

const lineOf = (name: string) => rowOf(name).querySelector<HTMLElement>("[data-row-line]")!;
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
    expect(document.getElementById("segment-panel-title")?.textContent).toBe("Other Song");
    expect(screen.queryByRole("heading", { name: "When and where" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /About this show/ }));
    expect(document.getElementById("segment-panel-title")).toBeNull();
    expect(screen.getByRole("heading", { name: "When and where" })).toBeTruthy();
  });

  it("collapses four tags to their count on the selected row, so the title keeps its room (HSA-541)", () => {
    const tags = ["probably", "partial", "not public", "sung by A. Guest"].map((label) => ({ label, group: "how" as const, tone: "plain" as const }));
    const { unmount } = render(<RowTags name={ROW_1} tags={tags} onOpen={() => {}} />);
    const shown = () => within(screen.getByRole("list", { name: `Facts of ${ROW_1}` })).getAllByRole("button").map((button) => button.textContent);
    expect(shown()).toEqual(["probably", "partial", "not public", "+1"]);
    unmount();
    render(<RowTags name={ROW_1} tags={tags} onOpen={() => {}} compact />);
    expect(shown()).toEqual(["+4"]);
    expect(screen.getByRole("button", { name: /^probably, partial, not public, sung by A. Guest: open them/ })).toBeTruthy();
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
  it("shows the seven cards, with every field of the show in them", () => {
    open();
    const cards = [...document.querySelectorAll("#record-panel [data-card] h2")].map((heading) => heading.textContent);
    expect(cards).toEqual(["When and where", "Bill", "Lineup", "Recordings", "Tapes we're looking for", "Page text and notes", "Sources · 0"]);
    const card = (title: string) => screen.getByRole("region", { name: title });
    const when = within(card("When and where"));
    for (const label of ["Date", "How the source words the date (optional)", "Time label", "Scheduled time", "Order on the date", "Status", "Event", "Event kind", "Show type"]) expect(when.getByLabelText(label)).toBeTruthy();
    expect(when.getByRole("button", { name: "Find place" })).toBeTruthy();
    const bill = within(card("Bill"));
    expect(bill.getByLabelText("Billed as")).toBeTruthy();
    expect(bill.getByRole("button", { name: "Find band" })).toBeTruthy();
    expect(bill.getByRole("button", { name: "Add to the bill" })).toBeTruthy();
    const lineup = within(card("Lineup"));
    expect(lineup.getByRole("group", { name: "Did Hunter perform?" })).toBeTruthy();
    expect(within(card("Recordings")).getByRole("button", { name: /Add a recording/ })).toBeTruthy();
    // Who sees the show is the strip's "Public ▾" menu, as on a band or person (HSA-555): no check box.
    const pageText = within(card("Page text and notes"));
    const choice = pageText.getByRole("combobox", { name: "Who sees this show" }) as HTMLSelectElement;
    const was = choice.value;
    fireEvent.change(choice, { target: { value: was === "public" ? "private" : "public" } });
    expect(choice.value).not.toBe(was);
    expect(pageText.queryByRole("checkbox", { name: /^Public/ })).toBeNull();
    expect(within(card("Sources · 0")).getByText("Old site data")).toBeTruthy();
  });

  it("puts the band and the bill in the list card's header", () => {
    open();
    expect(screen.getByRole("region", { name: /^Invented Band:/ })).toBeTruthy();
  });

  it("reads the list card's header from the draft: a new date and time label show before the save (HSA-541)", () => {
    open();
    expect(screen.getByRole("region", { name: "Invented Band: 1980-01-02" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "1981-03-04" } });
    fireEvent.change(screen.getByLabelText("Time label"), { target: { value: "late show" } });
    expect(screen.getByRole("region", { name: "Invented Band: 1981-03-04 · late show" })).toBeTruthy();
    // A date box that does not parse yet keeps the saved date.
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "1981-1" } });
    expect(screen.queryByRole("region", { name: /^Invented Band: 1981-1\b/ })).toBeNull();
  });

  it("names a set once: the heading \"Set 1\", then its type as \"Main set\" (HSA-553)", () => {
    open();
    const heading = screen.getByRole("heading", { name: "Set 1" });
    const line = heading.parentElement!;
    const type = within(line).getByRole("combobox", { name: "Set type of set 1" }) as HTMLSelectElement;
    expect(type.selectedOptions[0].textContent).toBe("Main set");
    // The select's label is for screen readers only: the line reads "Set 1 · Main set".
    expect(within(line).getByText("Set type of set 1").className).toBe("sr-only");
  });

  it("writes the end date's year, month and day into the show's date range (HSA-553)", () => {
    open();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "1981-03-04" } });
    fireEvent.change(screen.getByRole("textbox", { name: "End day" }), { target: { value: "6" } });
    expect((screen.getByLabelText("Date") as HTMLInputElement).value).toBe("1981-03-04");
    expect(screen.getByText("On the page: March 4, 1981 to March 6, 1981")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "End year" }), { target: { value: "1981" } });
    fireEvent.change(screen.getByRole("textbox", { name: "End month" }), { target: { value: "4" } });
    expect(screen.getByText("On the page: March 4, 1981 to April 6, 1981")).toBeTruthy();
  });

  it("places the History drawer in the panel body's box: under the header and above the save bar (HSA-541)", () => {
    open();
    const box = document.getElementById(HISTORY_ID)!.parentElement!;
    expect(box.hasAttribute("data-panel-body-box")).toBe(true);
    expect(box.querySelector("#record-panel-body")).toBeTruthy();
    expect(box.querySelector("[data-record-header]")).toBeNull();
    const saveBar = document.querySelector("#record-panel [role='region'] p.whitespace-nowrap");
    expect(saveBar).toBeTruthy();
    expect(box.contains(saveBar)).toBe(false);
  });

  it("leaves no closed group in the show editor", () => {
    open();
    expect(document.querySelector("[data-record-group]")).toBeNull();
    expect(document.querySelector("button[aria-expanded='false'] + p")).toBeNull();
  });
});
