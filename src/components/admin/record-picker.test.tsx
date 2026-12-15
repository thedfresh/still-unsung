import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the search of the picker.
const searchPickerAction = vi.fn();
vi.mock("@/app/admin/picker-action", () => ({
  searchPickerAction: (input: unknown) => searchPickerAction(input),
}));

import { RecordPicker } from "@/components/admin/record-picker";
import { forgetPicks } from "@/components/admin/ui/recent-picks";

// HSA-406, HSA-472: the record picker the editors share. It builds the option list from the matches
// and "+ new", and it shows the record that was picked. These tests replace browser tests of the
// search boxes and of the citation form's pickers.

const MATCHES = [
  { id: 4, label: "Invented Alpha", hint: "also Invented A." },
  { id: 5, label: "Invented Alphonse", hint: null },
];

beforeEach(() => {
  searchPickerAction.mockReset().mockResolvedValue({ ok: true, data: MATCHES });
});
afterEach(cleanup);

function pick(over: Partial<Parameters<typeof RecordPicker>[0]> = {}) {
  const onChange = vi.fn();
  const onNew = vi.fn();
  render(<RecordPicker kind="person" label="Contributor" value={null} onChange={onChange} emptyText="No contributor picked yet" onNew={onNew} {...over} />);
  return { onChange, onNew };
}

async function search(text: string) {
  fireEvent.click(screen.getByRole("button", { name: "Find contributor" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Search contributor by name" }), { target: { value: text } });
  return screen.findByRole("listbox", { name: "Matching contributor" });
}

describe("the options", () => {
  it("list the matches in the order the search gave them, and then + new with the typed name", async () => {
    pick();
    const list = await search("Invented Al");
    await waitFor(() => expect(within(list).getAllByRole("option")).toHaveLength(3));
    const options = within(list).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining("Invented Alpha"),
      expect.stringContaining("Invented Alphonse"),
      "+ New person: Invented Al",
    ]);
    expect(options[0].textContent).toContain("also Invented A.");
    expect(searchPickerAction).toHaveBeenCalledWith({
      kind: "person",
      q: "Invented Al",
    });
  });

  it("offer no + new where the caller gives no way to make one", async () => {
    pick({ onNew: undefined });
    const list = await search("Invented Al");
    await waitFor(() => expect(within(list).getAllByRole("option")).toHaveLength(2));
  });

  it("offer + new alone when nothing matches", async () => {
    searchPickerAction.mockResolvedValue({ ok: true, data: [] });
    pick();
    const list = await search("Nobody Known");
    await waitFor(() =>
      expect(
        within(list)
          .getAllByRole("option")
          .map((option) => option.textContent),
      ).toEqual(["+ New person: Nobody Known"]),
    );
  });

  it("offer + new when the search fails, under the problem", async () => {
    searchPickerAction.mockResolvedValue({ ok: false, error: { message: "The search failed." } });
    pick();
    const list = await search("Nobody Known");
    expect(within(list).getAllByRole("option").map((option) => option.textContent)).toEqual(["+ New person: Nobody Known"]);
    expect(screen.getByRole("alert").textContent).toBe("The search failed.");
  });

  it("do not offer + new when a match has the typed name, and list that match first", async () => {
    pick();
    const list = await search("invented alphonse");
    await waitFor(() => expect(within(list).getAllByRole("option")).toHaveLength(2));
    expect(within(list).getAllByRole("option").map((option) => option.textContent)).toEqual([
      expect.stringContaining("Invented Alphonse"),
      expect.stringContaining("Invented Alpha"),
    ]);
  });

  it("do not offer + new for a blank search", async () => {
    pick();
    fireEvent.click(screen.getByRole("button", { name: "Find contributor" }));
    expect(screen.queryByRole("option", { name: /\+ new/ })).toBeNull();
  });
});

describe("a pick", () => {
  it("sends the chosen match to the caller", async () => {
    const { onChange } = pick();
    const list = await search("Invented Al");
    fireEvent.click(await within(list).findByRole("option", { name: /Invented Alphonse/ }));
    expect(onChange).toHaveBeenCalledWith(MATCHES[1]);
  });

  it("sends the typed name for + new", async () => {
    const { onNew, onChange } = pick();
    const list = await search("Invented Al");
    fireEvent.click(
      await within(list).findByRole("option", {
        name: "+ New person: Invented Al",
      }),
    );
    expect(onNew).toHaveBeenCalledWith("Invented Al");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("the chosen record", () => {
  it("shows the empty words when nothing is picked, and no Clear button", () => {
    pick();
    expect(screen.getByText("No contributor picked yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear contributor" })).toBeNull();
  });

  it("shows a stored record as a link to its admin page, with a Clear button that sends null", () => {
    const { onChange } = pick({ value: { id: 4, label: "Invented Alpha" } });
    expect(screen.getByRole("link", { name: "Invented Alpha" }).getAttribute("href")).toBe("/admin/people/4");
    fireEvent.click(screen.getByRole("button", { name: "Clear contributor" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("shows a record the save will make as new, with no link", () => {
    pick({ value: { id: -1, label: "Invented Newcomer" } });
    expect(screen.getByText("Invented Newcomer (new person)")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Invented Newcomer" })).toBeNull();
  });

  it("has no Clear button for a field that must have a value", () => {
    pick({ value: { id: 4, label: "Invented Alpha" }, clearable: false });
    expect(screen.queryByRole("button", { name: "Clear contributor" })).toBeNull();
  });
});

describe("the one line (HSA-504)", () => {
  it("keeps the typed text when the line closes and opens again", async () => {
    pick();
    await search("Invented Al");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search contributor by name" }), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Find contributor" }));
    expect((screen.getByRole("combobox", { name: "Search contributor by name" }) as HTMLInputElement).value).toBe("Invented Al");
  });

  it("puts the focus in the search field when Find opens it", () => {
    pick();
    fireEvent.click(screen.getByRole("button", { name: "Find contributor" }));
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Search contributor by name" }));
  });

  it("returns the focus to the line after a pick", async () => {
    pick();
    const list = await search("Invented Al");
    fireEvent.click(await within(list).findByRole("option", { name: /Invented Alphonse/ }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Find contributor" })));
  });

  it("returns the focus to the line after Escape", async () => {
    pick();
    await search("Invented Al");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search contributor by name" }), { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Find contributor" })));
  });

  it("closes the search with Cancel or ×, picks nothing and returns the focus to the line (HSA-553)", async () => {
    const { onChange } = pick();
    for (const name of ["Cancel", "Close the search for contributor"]) {
      await search("Invented Al");
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.queryByRole("combobox", { name: "Search contributor by name" })).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Find contributor" })));
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it("lists a lately picked record before the others", async () => {
    forgetPicks();
    const { onChange } = pick();
    let list = await search("Invented Al");
    fireEvent.click(await within(list).findByRole("option", { name: /Invented Alphonse/ }));
    expect(onChange).toHaveBeenCalledWith(MATCHES[1]);
    list = await search("Invented Al");
    await waitFor(() => expect(within(list).getAllByRole("option")[0].textContent).toContain("Invented Alphonse"));
  });
});
