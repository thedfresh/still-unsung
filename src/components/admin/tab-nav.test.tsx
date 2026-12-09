import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CATALOGUE_TABS, CatalogueTabs } from "@/components/admin/catalogue/catalogue-tabs";
import { ChangesTabs } from "@/components/admin/changes/changes-list";

// The tabs of a list pane: the catalogue's six (HSA-435) and the changes' four (HSA-438). They
// replace the browser tests that opened each tab. Each tab has one address; the current tab says so.

afterEach(cleanup);

function links(label: string) {
  return within(screen.getByRole("navigation", { name: label })).getAllByRole("link");
}

describe("the catalogue tabs", () => {
  it("list Works, People, Bands, Places, Sources and Lists, each with its own address", () => {
    render(<CatalogueTabs active="bands" />);
    expect(links("Catalogue").map((link) => link.textContent)).toEqual(["Works", "People", "Bands", "Places", "Sources", "Lists"]);
    expect(links("Catalogue").map((link) => link.getAttribute("href"))).toEqual(CATALOGUE_TABS.map((tab) => tab.href));
    expect(links("Catalogue").map((link) => link.getAttribute("href"))).toContain("/admin/lists");
  });

  it("mark only the current tab", () => {
    render(<CatalogueTabs active="places" />);
    const current = links("Catalogue").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Places"]);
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

  it("mark only the current tab", () => {
    render(<ChangesTabs active="rules" />);
    const current = links("Changes").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Rules"]);
  });
});
