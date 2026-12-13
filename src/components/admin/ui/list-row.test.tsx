import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ListRow, RowList } from "@/components/admin/ui/list-row";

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

  it("has no Delete when the row is blocked, and says why", () => {
    list({ onDelete: () => {}, blocked: "A show uses it." });
    expect(screen.getAllByText("A show uses it.")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "More for row 1" })).toBeNull();
  });
});

describe("the keyboard", () => {
  it("moves a row with Alt+↑ and Alt+↓, and not past the ends", () => {
    const onMove = vi.fn();
    list({ onMove });
    const row = screen.getByText("two").closest("li")!;
    fireEvent.keyDown(row, { key: "ArrowUp", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(row, { key: "ArrowDown", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(2);
    onMove.mockClear();
    fireEvent.keyDown(screen.getByText("one").closest("li")!, {
      key: "ArrowUp",
      altKey: true,
    });
    expect(onMove).not.toHaveBeenCalled();
  });
});
