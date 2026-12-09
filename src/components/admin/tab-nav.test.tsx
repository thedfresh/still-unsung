import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CatalogueTabs } from "@/components/admin/catalogue/catalogue-tabs";
import { ChangesList, ChangesTabs } from "@/components/admin/changes/changes-list";
import { ListsPane } from "@/components/admin/catalogue/lists-pane";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/lists/set-types" }));

// The tabs of a list pane: the catalogue's six (HSA-435) and the changes' four (HSA-438). They
// replace the browser tests that opened each tab. Each tab has one address, written out here as a
// reader meets it; the current tab says so. What each page passes in as `active` is tested at the
// pane that passes it: `entity-list-pane.test.tsx` for the five lists, and the two panes below.

afterEach(cleanup);

function links(label: string) {
  return within(screen.getByRole("navigation", { name: label })).getAllByRole("link");
}

describe("the catalogue tabs", () => {
  it("list Works, People, Bands, Places, Sources and Lists, each with its own address", () => {
    render(<CatalogueTabs active="bands" />);
    expect(links("Catalogue").map((link) => link.textContent)).toEqual(["Works", "People", "Bands", "Places", "Sources", "Lists"]);
    expect(links("Catalogue").map((link) => link.getAttribute("href"))).toEqual(["/admin/works", "/admin/people", "/admin/bands", "/admin/places", "/admin/sources", "/admin/lists"]);
  });

  it("mark the Lists tab in the Lists pane, and only that one", () => {
    render(<ListsPane lists={[{ slug: "set-types", plural: "Set types", count: 3 }]} />);
    const current = links("Catalogue").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Lists"]);
  });
});

describe("the changes tabs", () => {
  it("list Previews, Drafts, Rules and Log, with Rules at its old address", () => {
    render(<ChangesTabs active="log" />);
    expect(links("Changes").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Previews", "/admin/changes/pending"],
      ["Drafts", "/admin/changes/drafts"],
      ["Rules", "/admin/rules"],
      ["Log", "/admin/changes"],
    ]);
  });

  it("mark the tab of the list that a Changes page draws, and only that one", () => {
    render(<ChangesList active="rules" intro="The rules that every save enforces." empty="No rules." rows={[]} />);
    const current = links("Changes").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Rules"]);
  });

  it("show the line of the list and its empty words, with the tabs above them", () => {
    render(<ChangesList active="drafts" intro="Your kept drafts." empty="You keep no drafts." rows={[]} />);
    expect(screen.getByText("You keep no drafts.")).toBeTruthy();
    expect(links("Changes").filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.textContent)).toEqual(["Drafts"]);
  });
});
