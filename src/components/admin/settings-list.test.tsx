import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsList } from "@/components/admin/settings-list";

let pathname = "/admin/tokens";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

// HSA-436, HSA-472: the list beside every settings page has one link for each page of the Settings
// job, and marks the open one. The pages are written out as a reader meets them. It replaces the
// browser test that opened each setting.

afterEach(cleanup);

const links = () => within(screen.getByRole("navigation", { name: "Settings" })).getAllByRole("link");

describe("the settings list", () => {
  it("has one link for each page of the Settings job, in order", () => {
    render(<SettingsList />);
    expect(links().map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      // HSA-502: Lists moved under Settings.
      ["Lists", "/admin/lists"],
      ["Users", "/admin/users"],
      ["Agent tokens", "/admin/tokens"],
      ["Import rules", "/admin/import-rules"],
      ["Design", "/admin/design"],
      ["Your account", "/admin/account"],
    ]);
  });

  it("marks only the page that is open", () => {
    render(<SettingsList />);
    expect(links().filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.getAttribute("href"))).toEqual(["/admin/tokens"]);
  });

  it("marks none on a page that is not a setting", () => {
    pathname = "/admin/works";
    render(<SettingsList />);
    expect(links().filter((link) => link.getAttribute("aria-current") === "page")).toEqual([]);
    pathname = "/admin/tokens";
  });
});
