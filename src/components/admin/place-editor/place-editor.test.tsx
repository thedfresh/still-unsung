import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { openGroups } from "@/components/admin/editor-edge-mocks";
import { PlaceEditor } from "@/components/admin/place-editor/place-editor";
import type { PlaceDraft, PlaceEditData, PlaceNameRow } from "@/lib/places/edit-types";

// HSA-472: the place editor's names: their order, the latest-name mark, and the name a show uses.
// It replaces the browser test of the place editor. What the save writes is in
// `tests/db/place-source-editors.test.ts`.

afterEach(cleanup);

const name = (id: number, text: string, position: number): PlaceNameRow => ({ key: `name-${id}`, id, rev: 1, removed: false, name: text, position, notes: [], citations: [] });

function data(): PlaceEditData {
  const draft: PlaceDraft = {
    fields: { pageText: "", publicMark: true, placeKindId: "" },
    notes: [],
    citations: [],
    externalIds: [],
    references: [],
    parentId: null,
    parentLabel: "",
    names: [name(1, "Invented Hall", 1), name(2, "Invented Arena", 2), name(3, "Invented Dome", 3)],
  };
  return {
    id: 50,
    rev: 1,
    name: "Invented Dome",
    publicHref: null,
    draft,
    kindChoices: [],
    chain: [],
    inside: [],
    namesUsed: [{ nameId: 1, shows: 2, unnamed: 0, firstYear: 1970, lastYear: 1972, outsideIds: 0, mentionedOn: [] }],
    showCount: 2,
    showsHref: "/admin/shows?place=50",
    directCount: 2,
    directHref: "/admin/shows?place=50&direct=1",
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
  };
}

// The tests read the fields: every group opens first (HSA-517).
const show = () => {
  render(<PlaceEditor data={data()} recent={[]} kept={null} />);
  openGroups();
};
/** The items of a row's ⋯ menu, which is closed again afterwards. */
function menuOf(name: string): string[] {
  const button = screen.queryByRole("button", { name: `More for ${name}` });
  if (!button) return [];
  fireEvent.click(button);
  const items = screen.getAllByRole("menuitem").map((item) => item.textContent ?? "");
  fireEvent.click(button);
  return items;
}

describe("the names of a place", () => {
  it("shows each name in order, and marks only the last one as the latest", () => {
    show();
    expect((screen.getByRole("textbox", { name: "Name 1" }) as HTMLInputElement).value).toBe("Invented Hall");
    expect((screen.getByRole("textbox", { name: "Name 3" }) as HTMLInputElement).value).toBe("Invented Dome");
    expect(screen.getAllByText("Latest name: the default for new shows.")).toHaveLength(1);
  });

  // HSA-528: each name has its own ↑ ↓ buttons; the ⋯ menu holds no move.
  it("has ↑ ↓ on every name, with name 1's ↑ and the last name's ↓ waiting", () => {
    show();
    const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
    expect(button("Move up name 1").disabled).toBe(true);
    expect(button("Move down name 1").disabled).toBe(false);
    expect(button("Move up name 3").disabled).toBe(false);
    expect(button("Move down name 3").disabled).toBe(true);
    expect(menuOf("name 1")).toEqual(["Cite this row"]);
    expect(menuOf("name 2")).toEqual(["Cite this row", "Delete"]);
  });

  it("opens the cite form of a name from Cite this row in the ⋯ menu", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "More for name 2" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cite this row" }));
    expect(screen.getByRole("dialog", { name: /^Cite .*name 2$/ })).toBeTruthy();
  });

  it("moves a name up with ↑, only the moved row turns green, and the latest-name mark follows the new last name", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Move up name 3" }));
    expect((screen.getByRole("textbox", { name: "Name 2" }) as HTMLInputElement).value).toBe("Invented Dome");
    expect((screen.getByRole("textbox", { name: "Name 3" }) as HTMLInputElement).value).toBe("Invented Arena");
    const row = (name: string) => screen.getByRole("textbox", { name }).closest("li")!;
    // Only the name whose ↑ was used is moved (HSA-528 review): the name it passed only shifted.
    expect(row("Name 2").getAttribute("data-change")).toBe("moved");
    expect(row("Name 3").getAttribute("data-change")).toBeNull();
    expect(row("Name 1").getAttribute("data-change")).toBeNull();
    expect(row("Name 3").textContent).toContain("Latest name");
    // Moved back, the list is as saved: no row is green.
    fireEvent.click(screen.getByRole("button", { name: "Move down name 2" }));
    expect(document.querySelectorAll("li[data-change]")).toHaveLength(0);
  });

  it("says why a name that shows use has no Remove button, and lets the others go", () => {
    show();
    expect(menuOf("name 1")).not.toContain("Delete");
    expect(menuOf("name 2")).toContain("Delete");
    expect(menuOf("name 3")).toContain("Delete");
  });

  it("adds a new name after the latest one", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a name" }));
    expect(screen.getByRole("textbox", { name: /^Name 4\b/ })).toBeTruthy();
    expect(screen.getByText("A new name is added after the latest name.")).toBeTruthy();
  });

  it("lists each stored name with its shows", () => {
    show();
    expect(screen.getByRole("link", { name: /Invented Hall: 2 shows/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Invented Arena: 0 shows/ })).toBeTruthy();
  });
});
