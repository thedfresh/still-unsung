import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { RecordGroup } from "@/components/admin/ui/record-group";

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
  it("opens the row's fields in place, one row at a time", () => {
    list();
    expect(screen.queryByText("details of one")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 1" }));
    expect(screen.getByText("details of one")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 2" }));
    expect(screen.queryByText("details of one")).toBeNull();
    expect(screen.getByText("details of two")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Details of row 2" }));
    expect(screen.queryByText("details of two")).toBeNull();
  });
});

describe("the ⋯ menu", () => {
  it("lists Move up, Move down and Delete for a middle row, and only what fits at the ends", () => {
    list({ onMove: () => {}, onDelete: () => {} });
    fireEvent.click(screen.getByRole("button", { name: "More for row 1" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Move down", "Delete"]);
    cleanup();
    list({ onMove: () => {}, onDelete: () => {} });
    fireEvent.click(screen.getByRole("button", { name: "More for row 2" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Move up", "Move down", "Delete"]);
  });

  it("moves and deletes through the menu", () => {
    const onMove = vi.fn();
    const onDelete = vi.fn();
    list({ onMove, onDelete });
    fireEvent.click(screen.getByRole("button", { name: "More for row 2" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Move up" }));
    expect(onMove).toHaveBeenCalledWith(0);
    fireEvent.click(screen.getByRole("button", { name: "More for row 2" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  // HSA-512: a row's own actions and its record panel join the one menu, so a row has one ⋯.
  it("holds the row's own actions after Move, then Cite, the notes and Delete", () => {
    render(
      <RowList>
        <ListRow rowKey="a" name="place 1" index={0} count={2} onMove={() => {}} actions={[{ label: "Split", onSelect: () => {} }]} onCite={() => {}} panel={<p>the notes</p>} onDelete={() => {}} after={<p>the rows of place 1</p>}>
          <span>a</span>
        </ListRow>
      </RowList>,
    );
    expect(screen.getByText("the rows of place 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "More for place 1" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Move down", "Split", "Cite this row", "Notes, mentions and changes", "Delete"]);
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
    const summary = screen.getByRole("button", { name: "Details of row 2" });
    fireEvent.keyDown(summary, { key: "ArrowUp", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(summary, { key: "ArrowDown", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(2);
    onMove.mockClear();
    fireEvent.keyDown(screen.getByRole("button", { name: "Details of row 1" }), { key: "ArrowUp", altKey: true });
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

/** A stand-in for the browser's drag data: what `setData` put in. */
function transfer(data: Record<string, string> = {}) {
  return {
    setData: (type: string, value: string) => {
      data[type] = value;
    },
    getData: (type: string) => data[type] ?? "",
    get types() {
      return Object.keys(data);
    },
    effectAllowed: "all",
  };
}

describe("the drag", () => {
  it("moves a row dragged by its handle to the row it is dropped on", () => {
    const onReorder = vi.fn();
    ordered(onReorder);
    const dataTransfer = transfer();
    fireEvent.dragStart(screen.getByRole("img", { name: "Drag row 3" }), { dataTransfer });
    const target = screen.getByText("one").closest("li")!;
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    expect(onReorder).toHaveBeenCalledWith(2, 0);
  });

  it("takes no drop of text or of another list's row", () => {
    const onReorder = vi.fn();
    ordered(onReorder);
    const target = screen.getByText("one").closest("li")!;
    fireEvent.drop(target, { dataTransfer: transfer({ "text/plain": "2" }) });
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("takes no drop of a row from another list", () => {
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
    const dataTransfer = transfer();
    fireEvent.dragStart(screen.getByRole("img", { name: "Drag row 2 of list 1" }), { dataTransfer });
    fireEvent.drop(screen.getByText("one of list 2").closest("li")!, { dataTransfer });
    expect(second).not.toHaveBeenCalled();
    fireEvent.drop(screen.getByText("one of list 1").closest("li")!, { dataTransfer });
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
    fireEvent.click(screen.getByRole("button", { name: "Details of row 1" }));
    expect(screen.queryByText("details of one")).toBeNull();
    rerender(refusedList("The date of member 1 is not a date."));
    expect(screen.queryByText("details of one")).toBeNull();
  });

  it("opens the closed group that holds it (HSA-517)", () => {
    const inGroup = (refusal: string) => (
      <RecordGroup id="members" title="Members" summary="Members: 1">
        {refusedList(refusal)}
      </RecordGroup>
    );
    const { rerender } = render(inGroup(""));
    const heading = screen.getByRole("button", { name: "Members" });
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    rerender(inGroup("The date of member 1 is not a date."));
    expect(heading.getAttribute("aria-expanded")).toBe("true");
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
