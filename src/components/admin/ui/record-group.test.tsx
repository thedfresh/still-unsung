import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupsStartOpen, OpenGroupsMemory, RecordGroup, revealInGroup } from "@/components/admin/ui/record-group";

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
});
