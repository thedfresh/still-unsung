import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TabNav } from "@/components/admin/tab-nav";
import { CHANGES_TABS, SETTINGS_TABS } from "@/components/admin/job-frame";
import { TAB_CHIP_CLASS } from "@/components/admin/ui/styles";

// The tabs of the Changes and Settings jobs (HSA-438, HSA-436), as chips beside the page's title
// (HSA-541). They replace the browser tests that opened each tab. Each tab has one address, written
// out here as a reader meets it; the open tab says so and is raised.

afterEach(cleanup);

function links(label: string) {
  return within(screen.getByRole("navigation", { name: label })).getAllByRole("link");
}

describe("the changes tabs", () => {
  it("list Previews, Drafts, Rules and Log, with Rules at its old address", () => {
    render(<TabNav label="Changes" tabs={CHANGES_TABS} active="log" />);
    expect(links("Changes").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Previews", "/admin/changes/pending"],
      ["Drafts", "/admin/changes/drafts"],
      ["Rules", "/admin/rules"],
      ["Log", "/admin/changes"],
    ]);
  });

  it("mark the open tab, and only that one, as a chip", () => {
    render(<TabNav label="Changes" tabs={CHANGES_TABS} active="rules" />);
    const current = links("Changes").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Rules"]);
    for (const link of links("Changes")) expect(link.className).toBe(TAB_CHIP_CLASS);
  });
});

describe("the settings tabs", () => {
  it("have one chip for each page of the Settings job, in order", () => {
    render(<TabNav label="Settings" tabs={SETTINGS_TABS} active="/admin/tokens" />);
    expect(links("Settings").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      // HSA-502: Lists moved under Settings.
      ["Lists", "/admin/lists"],
      ["Users", "/admin/users"],
      ["Agent tokens", "/admin/tokens"],
      // HSA-657: the broken outside links.
      ["Broken links", "/admin/links"],
      // HSA-629: the guide pages and their editor.
      ["Guide pages", "/admin/guide-pages"],
      ["Import rules", "/admin/import-rules"],
      ["Design", "/admin/design"],
      ["Your account", "/admin/account"],
    ]);
    expect(links("Settings").filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.getAttribute("href"))).toEqual(["/admin/tokens"]);
  });

  it("mark none on the Settings page itself", () => {
    render(<TabNav label="Settings" tabs={SETTINGS_TABS} active={null} />);
    expect(links("Settings").filter((link) => link.getAttribute("aria-current") === "page")).toEqual([]);
  });
});
