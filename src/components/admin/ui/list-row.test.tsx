import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { moveItem } from "@/lib/order/move-item";
import { rowChanges } from "@/lib/order/row-changes";

// HSA-504: the one pattern for a list inside a record.

afterEach(cleanup);

function list(
  over: {
    onMove?: (to: number) => void;
    onDelete?: () => void;
    blocked?: string | null;
  } = {},
) {
  render(
    <RowList>
      {["one", "two", "three"].map((name, index) => (
        <ListRow key={name} rowKey={name} name={`row ${index + 1}`} index={index} count={3} summary={`summary ${index + 1}`} details={<p>details of {name}</p>} {...over}>
          <span>{name}</span>
        </ListRow>
      ))}
    </RowList>,
  );
}

describe("the summary", () => {
  // WCAG 2.5.3, label in name: the button's name holds the words it shows (HSA-542).
  it("names the button by the row and the words it shows", () => {
    list();
    expect(screen.getByRole("button", { name: "Details of row 1: summary 1" }).textContent).toBe("summary 1");
  });

  it("opens the row's fields in place, one row at a time", () => {
    list();
    expect(screen.queryByText("details of one")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 1: summary 1" }));
    expect(screen.getByText("details of one")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 2: summary 2" }));
    expect(screen.queryByText("details of one")).toBeNull();
    expect(screen.getByText("details of two")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 2: summary 2" }));
    expect(screen.queryByText("details of two")).toBeNull();
  });
});

// HSA-528: every row of an ordered list has its own ↑ and ↓ buttons; the ⋯ menu holds no move.
describe("the ↑ and ↓ buttons", () => {
  it("move a row one place, and wait at the ends", () => {
    const onMove = vi.fn();
    list({ onMove, onDelete: () => {} });
    fireEvent.click(screen.getByRole("button", { name: "Move up row 2" }));
    expect(onMove).toHaveBeenLastCalledWith(0);
    fireEvent.click(screen.getByRole("button", { name: "Move down row 2" }));
    expect(onMove).toHaveBeenLastCalledWith(2);
    expect((screen.getByRole("button", { name: "Move up row 1" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Move down row 3" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "More for row 2" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Delete"]);
  });

  it("are not there in a list with no order", () => {
    list({ onDelete: () => {} });
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
  });
});

describe("a changed row", () => {
  it("has the unsaved fill and a green dot with its word, read from the list's changes", () => {
    render(
      <RowList
        changes={
          new Map([
            ["one", "moved"],
            ["two", "changed"],
            ["three", "removed"],
          ])
        }
      >
        {["one", "two", "three", "four"].map((name, index) => (
          <ListRow key={name} rowKey={name} name={`row ${index + 1}`} index={index} count={4}>
            <span>{name}</span>
          </ListRow>
        ))}
      </RowList>,
    );
    const row = (name: string) => screen.getByText(name).closest("li")!;
    expect(row("one").className).toContain("bg-unsaved-tint");
    expect(row("one").textContent).toContain("moved");
    expect(row("two").getAttribute("data-change")).toBe("changed");
    expect(row("two").textContent).toContain("changed");
    // A removed row keeps its own mark, and an unchanged row has none.
    for (const name of ["three", "four"]) {
      expect(row(name).className).not.toContain("bg-unsaved-tint");
      expect(row(name).querySelector("[data-change]")).toBeNull();
    }
  });

  it("takes the row's own change first", () => {
    render(
      <RowList>
        <ListRow rowKey="one" name="row 1" index={0} count={1} change="new">
          <span>one</span>
        </ListRow>
      </RowList>,
    );
    expect(screen.getByText("one").closest("li")!.getAttribute("data-change")).toBe("new");
  });
});

/** A list that moves its own rows and marks them from the saved order, as an editor does (HSA-528). */
function Moving() {
  const saved = ["one", "two", "three"].map((key) => ({ key }));
  const [rows, setRows] = useState(saved);
  return (
    <RowList changes={(moved) => rowChanges(saved, rows, moved)}>
      {rows.map((row, index) => (
        <ListRow key={row.key} rowKey={row.key} name={`row ${index + 1}`} index={index} count={rows.length} onMove={(to) => setRows(moveItem(rows, index, to))}>
          <span>{row.key}</span>
        </ListRow>
      ))}
    </RowList>
  );
}

describe("one move", () => {
  const marked = () => [...document.querySelectorAll("li[data-change]")].map((row) => `${row.textContent?.replace(/moved.*/, "")}: ${row.getAttribute("data-change")}`);

  it("marks only the row whose ↑ or ↓ was used, not the neighbour it swapped with", () => {
    render(<Moving />);
    fireEvent.click(screen.getByRole("button", { name: "Move down row 1" }));
    expect(marked()).toEqual(["one: moved"]);
    fireEvent.click(screen.getByRole("button", { name: "Move up row 2" }));
    expect(marked()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Move up row 2" }));
    expect(marked()).toEqual(["two: moved"]);
  });

  it("gives the focus to the other arrow when the row reaches the top or the bottom", () => {
    render(<Moving />);
    // A click in a browser focuses the button first.
    const press = (name: string) => {
      const button = screen.getByRole("button", { name });
      button.focus();
      fireEvent.click(button);
    };
    press("Move up row 2");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move down row 1" }));
    press("Move down row 2");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move up row 3" }));
    // A step that does not reach an end leaves the focus on the button used.
    press("Move up row 3");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move up row 2" }));
  });
});

describe("the ⋯ menu", () => {
  it("deletes through the menu", () => {
    const onDelete = vi.fn();
    list({ onMove: () => {}, onDelete });
    fireEvent.click(screen.getByRole("button", { name: "More for row 2" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  // HSA-512: a row's own actions and its record panel join the one menu, so a row has one ⋯.
  it("holds the row's own actions, then Cite, the notes and Delete", () => {
    render(
      <RowList>
        <ListRow rowKey="a" name="place 1" index={0} count={2} onMove={() => {}} actions={[{ label: "Split", onSelect: () => {} }]} onCite={() => {}} panel={<p>the notes</p>} onDelete={() => {}} after={<p>the rows of place 1</p>}>
          <span>a</span>
        </ListRow>
      </RowList>,
    );
    expect(screen.getByText("the rows of place 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "More for place 1" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Split", "Cite this row", "Notes, mentions and changes", "Delete"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Notes, mentions and changes" }));
    expect(screen.getByText("the notes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close: Notes, mentions and changes of place 1" }));
    expect(screen.queryByText("the notes")).toBeNull();
  });

  it("has no Delete when the row is blocked, and says why", () => {
    list({ onDelete: () => {}, blocked: "A show uses it." });
    expect(screen.getAllByText("A show uses it.")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "More for row 1" })).toBeNull();
  });
});

describe("the keyboard", () => {
  it("moves a row with Alt+↑ and Alt+↓ on its summary, and not past the ends", () => {
    const onMove = vi.fn();
    list({ onMove });
    const summary = screen.getByRole("button", { name: "Details of row 2: summary 2" });
    fireEvent.keyDown(summary, { key: "ArrowUp", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(summary, { key: "ArrowDown", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(2);
    onMove.mockClear();
    fireEvent.keyDown(screen.getByRole("button", { name: "Details of row 1: summary 1" }), { key: "ArrowUp", altKey: true });
    expect(onMove).not.toHaveBeenCalled();
  });

  it("moves a row with Alt+↑ on its drag handle", () => {
    const onMove = vi.fn();
    ordered(vi.fn(), { onMove });
    fireEvent.keyDown(screen.getByRole("img", { name: "Drag row 3" }), { key: "ArrowUp", altKey: true });
    expect(onMove).toHaveBeenCalledWith(1);
  });

  it("leaves Alt+↑ and Alt+↓ to a field in the row or in its open details", () => {
    const onMove = vi.fn();
    render(
      <RowList>
        {["one", "two"].map((name, index) => (
          <ListRow key={name} rowKey={name} name={`row ${index + 1}`} index={index} count={2} onMove={onMove} details={<input aria-label={`note of ${name}`} />}>
            <input aria-label={`name of ${name}`} />
          </ListRow>
        ))}
      </RowList>,
    );
    fireEvent.keyDown(screen.getByRole("textbox", { name: "name of two" }), { key: "ArrowUp", altKey: true });
    fireEvent.click(screen.getByRole("button", { name: "Details of row 2" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "note of two" }), { key: "ArrowUp", altKey: true });
    expect(onMove).not.toHaveBeenCalled();
  });
});

/** A list with a drag handle: `onReorder` gets the moves. */
function ordered(onReorder: (from: number, to: number) => void, over: { onMove?: (to: number) => void } = {}) {
  render(
    <RowList onReorder={onReorder}>
      {["one", "two", "three"].map((name, index) => (
        <ListRow key={name} rowKey={name} name={`row ${index + 1}`} index={index} count={3} {...over}>
          <span>{name}</span>
        </ListRow>
      ))}
    </RowList>,
  );
}

/** Rows 40 px high from the top of the page, as jsdom lays out nothing: row i spans 40·i to 40·i + 40. */
function layOut() {
  document.querySelectorAll<HTMLElement>("li[data-row-index]").forEach((row) => {
    const top = 40 * Number(row.dataset.rowIndex);
    row.getBoundingClientRect = () => ({ top, bottom: top + 40, height: 40, left: 0, right: 400, width: 400, x: 0, y: top, toJSON: () => ({}) });
  });
}

/** A drag by touch with pointer events (HSA-528): press on the handle, move to `y`, and lift. */
function touchDrag(handle: HTMLElement, from: number, to: number, lift = true) {
  fireEvent.pointerDown(handle, { pointerId: 7, pointerType: "touch", button: 0, clientY: from });
  fireEvent.pointerMove(handle, { pointerId: 7, pointerType: "touch", clientY: to });
  if (lift) fireEvent.pointerUp(handle, { pointerId: 7, pointerType: "touch", clientY: to });
}

/** Row 3 dragged by touch to the top of the list, still held: the row lifts. */
function holdRow3AtTop() {
  const onReorder = vi.fn();
  ordered(onReorder);
  layOut();
  const handle = screen.getByRole("img", { name: "Drag row 3" });
  touchDrag(handle, 100, 10, false);
  expect(screen.getByText("three").closest("li")!.className).toContain("shadow-raised");
  return { onReorder, handle };
}

describe("the drag", () => {
  it("moves a row dragged up by touch, with the gold line where it drops while it moves", () => {
    const { onReorder, handle } = holdRow3AtTop();
    // The gold line is at the top of row 1.
    expect(screen.getByText("one").closest("li")!.querySelector("[data-testid=drop-line]")).toBeTruthy();
    fireEvent.pointerUp(handle, { pointerId: 7, pointerType: "touch", clientY: 10 });
    expect(onReorder).toHaveBeenCalledWith(2, 0);
    expect(document.querySelector("[data-testid=drop-line]")).toBeNull();
  });

  it("moves a row dragged down past the middle of the next row", () => {
    const onReorder = vi.fn();
    ordered(onReorder);
    layOut();
    touchDrag(screen.getByRole("img", { name: "Drag row 1" }), 20, 70);
    expect(onReorder).toHaveBeenCalledWith(0, 1);
  });

  it("does not move on a tap, or on a drop back in its own place", () => {
    const onReorder = vi.fn();
    ordered(onReorder);
    layOut();
    const handle = screen.getByRole("img", { name: "Drag row 2" });
    touchDrag(handle, 60, 62);
    touchDrag(handle, 60, 50);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("ends as a cancelled drag when the handle loses the pointer, so no row stays lifted", () => {
    const { onReorder, handle } = holdRow3AtTop();
    fireEvent.lostPointerCapture(handle, { pointerId: 7, pointerType: "touch" });
    expect(screen.getByText("three").closest("li")!.className).not.toContain("shadow-raised");
    expect(document.querySelector("[data-testid=drop-line]")).toBeNull();
    fireEvent.pointerUp(handle, { pointerId: 7, pointerType: "touch", clientY: 10 });
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("drops only among the rows of its own list", () => {
    const first = vi.fn();
    const second = vi.fn();
    render(
      <>
        {[first, second].map((onReorder, list) => (
          <RowList key={list} onReorder={onReorder}>
            {["one", "two"].map((name, index) => (
              <ListRow key={name} rowKey={name} name={`row ${index + 1} of list ${list + 1}`} index={index} count={2}>
                <span>{`${name} of list ${list + 1}`}</span>
              </ListRow>
            ))}
          </RowList>
        ))}
      </>,
    );
    layOut();
    touchDrag(screen.getByRole("img", { name: "Drag row 2 of list 1" }), 60, 5);
    expect(second).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledWith(1, 0);
  });
});

describe("a refused row", () => {
  function refusedList(refusal: string) {
    return (
      <SaveRefusal.Provider value={refusal}>
        <RowList>
          <ListRow rowKey="one" name="row 1" index={0} count={1} summary="summary 1" details={<p>details of one</p>} refused={refusal !== ""}>
            <span>one</span>
          </ListRow>
        </RowList>
      </SaveRefusal.Provider>
    );
  }

  it("opens on a new refusal, and can be closed again while the refusal stands", () => {
    const { rerender } = render(refusedList(""));
    expect(screen.queryByText("details of one")).toBeNull();
    rerender(refusedList("The date of member 1 is not a date."));
    expect(screen.getByText("details of one")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 1: summary 1" }));
    expect(screen.queryByText("details of one")).toBeNull();
    rerender(refusedList("The date of member 1 is not a date."));
    expect(screen.queryByText("details of one")).toBeNull();
  });

});

describe("Cite this row", () => {
  it("is in the ⋯ menu when the row can be cited, and calls onCite", () => {
    const onCite = vi.fn();
    render(
      <RowList>
        <ListRow rowKey="one" name="row 1" index={0} count={1} onCite={onCite} onDelete={() => {}}>
          <span>one</span>
        </ListRow>
      </RowList>,
    );
    fireEvent.click(screen.getByRole("button", { name: "More for row 1" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Cite this row", "Delete"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Cite this row" }));
    expect(onCite).toHaveBeenCalledTimes(1);
  });
});

// HSA-555: a row the draft added is a box the curator opened: Cancel and × drop it.
describe("a new row", () => {
  it("has Cancel and × that drop it, as Delete does; a stored row has neither", () => {
    const onDelete = vi.fn();
    render(
      <RowList changes={new Map([["one", "new" as const]])}>
        <ListRow rowKey="one" name="the new note" index={0} count={3} onDelete={onDelete} />
        <ListRow rowKey="two" name="the old note" index={1} count={3} onDelete={onDelete} />
        <ListRow rowKey="three" name="the added name" index={2} count={3} added onDelete={onDelete} />
      </RowList>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel the new note" }));
    fireEvent.click(screen.getByRole("button", { name: "Close the new note without saving" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the added name" }));
    expect(onDelete).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("button", { name: "Cancel the old note" })).toBeNull();
  });
});
