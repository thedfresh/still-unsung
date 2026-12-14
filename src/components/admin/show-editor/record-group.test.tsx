import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { draftChangedAt, GroupDraft, GroupsStartOpen, OpenGroupsMemory, RecordGroup, revealInGroup } from "@/components/admin/show-editor/record-group";

let path = "/admin/bands/1";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

// HSA-517: the one group of a record page. It starts as its title and a one-line summary; a click
// opens it; several may be open; a jump to an element inside opens its group.

afterEach(cleanup);

function two(startOpen = false) {
  render(
    <GroupsStartOpen value={startOpen}>
      <RecordGroup id="members" title="Members" summary="Members: Invented One · 1977–1978">
        <label>
          Name <input />
        </label>
      </RecordGroup>
      <RecordGroup id="names" title="Names" summary="Names: 2">
        <p id="inside">Inside the names</p>
      </RecordGroup>
    </GroupsStartOpen>,
  );
}

describe("a group of a record page", () => {
  it("starts closed, as its title and summary, with its fields hidden", () => {
    two();
    const button = screen.getByRole("button", { name: "Members" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Members: Invented One · 1977–1978")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Members" })).toBeTruthy();
  });

  it("opens on a click of the title or the summary, and keeps several open", () => {
    two();
    fireEvent.click(screen.getByRole("button", { name: "Members" }));
    fireEvent.click(screen.getByText("Names: 2"));
    expect(screen.getByRole("button", { name: "Members" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Names" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Name" })).toBeTruthy();
    // Open, the summary goes: the fields say it.
    expect(screen.queryByText("Names: 2")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Members" }));
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
  });

  it("opens the group that holds an element a jump goes to", () => {
    two();
    act(() => revealInGroup(document.getElementById("inside")));
    expect(screen.getByRole("button", { name: "Names" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Members" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("starts open where the page asks: a new record has no summary to read", () => {
    two(true);
    expect(screen.getByRole("textbox", { name: "Name" })).toBeTruthy();
  });

  it("stays open when a save draws the editor anew, and stays closed when it was closed", () => {
    const group = (key: string) => (
      <OpenGroupsMemory>
        <div key={key}>
          <RecordGroup id="members" title="Members" summary="Members: 1">
            <p>Inside the members</p>
          </RecordGroup>
          <RecordGroup id="names" title="Names" summary="Names: 2">
            <p>Inside the names</p>
          </RecordGroup>
        </div>
      </OpenGroupsMemory>
    );
    const { rerender } = render(group("rev 1"));
    fireEvent.click(screen.getByRole("button", { name: "Members" }));
    // A new key mounts the groups again, as the editor does after a save.
    rerender(group("rev 2"));
    expect(screen.getByRole("button", { name: "Members" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Names" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("says a closed group holds unsaved changes, by the draft paths it edits, and not when open", () => {
    const base = { fields: { name: "Invented", pageText: "" }, members: [{ key: "m1" }] };
    const page = (work: typeof base) => (
      <GroupDraft value={{ base, work }}>
        <RecordGroup id="fields" title="What it is" summary="Invented" changes={["fields.name"]}>
          <p>Inside the fields</p>
        </RecordGroup>
        <RecordGroup id="members" title="Members" summary="Members: 1" changes={["members"]}>
          <p>Inside the members</p>
        </RecordGroup>
      </GroupDraft>
    );
    const { rerender } = render(page(base));
    expect(screen.queryByText(/changed/)).toBeNull();
    // The page text is another group's: the fields group stays as it was.
    rerender(page({ ...base, fields: { ...base.fields, pageText: "New words" } }));
    expect(screen.queryByText(/changed/)).toBeNull();
    rerender(page({ ...base, members: [{ key: "m1" }, { key: "m2" }] }));
    const members = screen.getByRole("button", { name: "Members" });
    expect(document.getElementById("members-summary")!.textContent).toBe("Members: 1 · changed");
    expect(document.getElementById("fields-summary")!.textContent).toBe("Invented");
    fireEvent.click(members);
    expect(document.getElementById("members-summary")).toBeNull();
  });

  it("finds a change at a dotted path, and none without a draft", () => {
    const draft = { base: { fields: { title: "A" }, list: [1] }, work: { fields: { title: "B" }, list: [1] } };
    expect(draftChangedAt(draft, ["fields.title"])).toBe(true);
    expect(draftChangedAt(draft, ["list", "fields.missing.deeper"])).toBe(false);
    expect(draftChangedAt(null, ["fields.title"])).toBe(false);
  });

  it("keeps each record's open groups by the router's path: a step to the next record does not open its groups", () => {
    const page = () => (
      <OpenGroupsMemory>
        <RecordGroup id="members" title="Members" summary="Members: 1">
          <p>Inside the members</p>
        </RecordGroup>
      </OpenGroupsMemory>
    );
    path = "/admin/bands/1";
    const { rerender } = render(page());
    fireEvent.click(screen.getByRole("button", { name: "Members" }));
    // The same group stays mounted while the router steps to the next record.
    path = "/admin/bands/2";
    rerender(page());
    expect(screen.getByRole("button", { name: "Members" }).getAttribute("aria-expanded")).toBe("false");
    path = "/admin/bands/1";
    rerender(page());
    expect(screen.getByRole("button", { name: "Members" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("opens when a refused row inside it opens (HSA-517)", () => {
    const inGroup = (refusal: string) => (
      <RecordGroup id="members" title="Members" summary="Members: 1">
        <SaveRefusal.Provider value={refusal}>
          <RowList>
            <ListRow rowKey="one" name="row 1" index={0} count={1} summary="summary 1" details={<p>details of one</p>} refused={refusal !== ""}>
              <span>one</span>
            </ListRow>
          </RowList>
        </SaveRefusal.Provider>
      </RecordGroup>
    );
    const { rerender } = render(inGroup(""));
    const heading = screen.getByRole("button", { name: "Members" });
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    rerender(inGroup("The date of member 1 is not a date."));
    expect(heading.getAttribute("aria-expanded")).toBe("true");
  });
});
