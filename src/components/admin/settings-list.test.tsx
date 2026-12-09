import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsList } from "@/components/admin/settings-list";
import { ADMIN_NAV } from "@/lib/admin-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/tokens" }));

// HSA-436: the list beside every settings page has one link per page of the Settings job, and marks
// the current one. It replaces the browser test that opened each setting.

afterEach(cleanup);

describe("the settings list", () => {
  it("has one link for each page of the Settings job", () => {
    render(<SettingsList />);
    const links = within(screen.getByRole("navigation", { name: "Settings" })).getAllByRole("link");
    const expected = ADMIN_NAV.filter((item) => item.job === "settings");
    expect(expected.length).toBeGreaterThanOrEqual(5);
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(expected.map((item) => [item.label, item.href]));
  });

  it("marks only the page that is open", () => {
    render(<SettingsList />);
    const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.getAttribute("href"))).toEqual(["/admin/tokens"]);
  });
});
