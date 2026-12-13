import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChoicePicker, type PickChoice } from "./choice-picker";

// HSA-513: the picker line over a list the draft holds (passages, versions). Invented data only.

const PASSAGES: PickChoice[] = [
  { key: "p-1", label: "verse 1" },
  { key: "p-2", label: "chorus", detail: "at part 2" },
  { key: "p-3", label: "verse 2" },
];

afterEach(cleanup);

function draw(over: Partial<Parameters<typeof ChoicePicker>[0]> = {}) {
  const onPick = vi.fn();
  const onNew = vi.fn();
  render(<ChoicePicker label="Passage of part 1" word="passage" noun="passage" value={null} choices={PASSAGES} emptyText="No passage yet" onPick={onPick} onNew={onNew} {...over} />);
  return { onPick, onNew };
}

const open = () => {
  fireEvent.click(screen.getByRole("button", { name: "Find passage" }));
  return screen.getByRole("combobox", { name: "Search passage" });
};

describe("the choice picker", () => {
  it("lists every choice as soon as it opens, then + New, with the cursor in the search", () => {
    draw();
    const box = open();
    expect(document.activeElement).toBe(box);
    const options = within(screen.getByRole("listbox", { name: "Matching passage" })).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["verse 1", "chorusat part 2", "verse 2", "+ New passage"]);
  });

  it("narrows the list as you type, folded as the record search folds a name", () => {
    draw();
    fireEvent.change(open(), { target: { value: "VERSE" } });
    const options = within(screen.getByRole("listbox", { name: "Matching passage" })).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["verse 1", "verse 2", "+ New passage: VERSE"]);
  });

  it("picks a choice by its key and closes the line", () => {
    const { onPick } = draw();
    open();
    fireEvent.click(screen.getByRole("option", { name: "verse 2" }));
    expect(onPick).toHaveBeenCalledWith("p-3");
    expect(screen.getByRole("button", { name: "Find passage" })).toBeTruthy();
  });

  it("sends the typed text for + New", () => {
    const { onNew, onPick } = draw();
    fireEvent.change(open(), { target: { value: "bridge" } });
    fireEvent.click(screen.getByRole("option", { name: "+ New passage: bridge" }));
    expect(onNew).toHaveBeenCalledWith("bridge");
    expect(onPick).not.toHaveBeenCalled();
  });

  it("offers no + New when a choice is exactly the typed text, folded", () => {
    draw();
    fireEvent.change(open(), { target: { value: "Chorus " } });
    expect(screen.getByRole("option", { name: "chorusat part 2" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /New passage/ })).toBeNull();
  });

  it("offers no + New where the caller cannot make one", () => {
    draw({ onNew: undefined });
    open();
    expect(screen.queryByRole("option", { name: /New passage/ })).toBeNull();
  });

  it("shows the picked choice with × to clear it, or the empty words in grey", () => {
    const { onPick } = draw({ value: "p-2" });
    expect(screen.getByText("chorus")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear passage" }));
    expect(onPick).toHaveBeenCalledWith(null);
    cleanup();
    draw({ value: "p-2", clearable: false });
    expect(screen.queryByRole("button", { name: "Clear passage" })).toBeNull();
    cleanup();
    draw();
    expect(screen.getByText("No passage yet")).toBeTruthy();
  });

  it("names its buttons by the label when no noun is given, so each line of a list has its own", () => {
    draw({ noun: undefined });
    fireEvent.click(screen.getByRole("button", { name: "Find passage of part 1" }));
    expect(screen.getByRole("combobox", { name: "Search passage of part 1" })).toBeTruthy();
  });

  it("opens at once with startOpen, and Escape tells an add button to take the line away", () => {
    const onClose = vi.fn();
    draw({ startOpen: true, onClose });
    const box = screen.getByRole("combobox", { name: "Search passage" });
    expect(document.activeElement).toBe(box);
    fireEvent.keyDown(box, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
