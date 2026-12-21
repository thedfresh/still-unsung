import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminTopBar } from "./admin-top-bar";

let pathname = "/admin/works/5";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/admin/picker-action", () => ({ adminSearchAction: vi.fn(async () => ({ ok: true, data: [] })) }));

// HSA-526: the top bar marks the current job's tab, and its menu holds Settings and Changes with the count of what waits.

afterEach(cleanup);

describe("AdminTopBar", () => {
  it("has a tab for each record type, and marks the current one", () => {
    pathname = "/admin/works/5";
    const { getByRole } = render(<AdminTopBar />);
    const nav = getByRole("navigation", { name: "Admin" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual(["Shows", "Songs", "People", "Bands", "Places", "Sources"]);
    expect(within(nav).getByRole("link", { name: "Songs" }).getAttribute("aria-current")).toBe("page");
    expect(nav.querySelectorAll("[aria-current=page]")).toHaveLength(1);
  });

  it("opens Settings and Changes from the menu, with who is signed in", () => {
    pathname = "/admin/changes";
    const { getByRole, queryByRole, getByText } = render(<AdminTopBar account={<span>Signed in as a@example.com</span>} />);
    expect(queryByRole("menu")).toBeNull();
    expect(getByRole("navigation", { name: "Admin" }).querySelectorAll("[aria-current=page]")).toHaveLength(0);
    fireEvent.click(getByRole("button", { name: /^Settings and Changes/ }));
    const menu = getByRole("menu", { name: "Settings and Changes" });
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Settings", "Changes"]);
    expect(within(menu).getByRole("menuitem", { name: "Changes" }).getAttribute("aria-current")).toBe("page");
    expect(getByText("Signed in as a@example.com")).toBeTruthy();
  });

  it("keeps the menu open after a tap until the new page is there, then closes it for good", () => {
    pathname = "/admin/shows";
    const { getByRole, queryByRole, rerender } = render(<AdminTopBar />);
    fireEvent.click(getByRole("button", { name: "Settings and Changes" }));
    const link = getByRole("menuitem", { name: "Settings" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(queryByRole("menu")).not.toBeNull();
    pathname = "/admin/settings";
    rerender(<AdminTopBar />);
    expect(queryByRole("menu")).toBeNull();
    pathname = "/admin/shows";
    rerender(<AdminTopBar />);
    expect(queryByRole("menu")).toBeNull();
  });

  it("shows the Changes count on the menu button and on Changes, hidden at 0", () => {
    const { queryByTestId, rerender, getByTestId, getByRole } = render(<AdminTopBar changesCount={0} />);
    expect(queryByTestId("changes-badge")).toBeNull();
    rerender(<AdminTopBar changesCount={3} />);
    expect(getByTestId("changes-badge").textContent).toContain("3");
    fireEvent.click(getByRole("button", { name: /^Settings and Changes/ }));
    expect(getByTestId("changes-badge-menu").textContent).toContain("3");
  });

  it("clears its search box with the × inside it and with Escape, and keeps the focus in the box (HSA-548)", () => {
    const { getByRole, queryByRole } = render(<AdminTopBar />);
    const box = getByRole("combobox", { name: "Search the archive" }) as HTMLInputElement;
    expect(queryByRole("button", { name: "Clear search" })).toBeNull();
    fireEvent.change(box, { target: { value: "Invented" } });
    fireEvent.click(getByRole("button", { name: "Clear search" }));
    expect(box.value).toBe("");
    expect(document.activeElement).toBe(box);
    expect(queryByRole("button", { name: "Clear search" })).toBeNull();
    fireEvent.change(box, { target: { value: "Invented" } });
    fireEvent.keyDown(box, { key: "Escape" });
    expect(box.value).toBe("");
  });
});
