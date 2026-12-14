import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/shows/7", useSearchParams: () => new URLSearchParams("year=1980&sort=newest") }));

import { RecordHeader, recordMenuItems } from "./record-header";

// HSA-516: the one record header of every record page. Each editor's use of it is in its own test
// (`editor-form.test.tsx`, `work-editor.test.tsx`); the browser test is `tests/e2e/admin-record-header.tablet.spec.ts`.

afterEach(cleanup);

const noop = () => {};

describe("the ⋯ menu of a record header", () => {
  it("lists every item in the one order, with Delete last and in red", () => {
    const items = recordMenuItems({ noun: "show", onCite: noop, publicHref: "/shows/x", onHistory: noop, onChanges: noop, more: [{ label: "Copy reference", onSelect: noop }], onMerge: noop, onDelete: noop });
    expect(items.map((item) => item.label)).toEqual(["Cite the whole show…", "Public page", "History", "Changes to this show", "Copy reference", "Merge into another show…", "Delete this show…"]);
    expect(items.at(-1)?.danger).toBeDefined();
    expect(items.slice(0, -1).every((item) => !item.danger)).toBe(true);
  });

  it("leaves out what the record does not have", () => {
    expect(recordMenuItems({ noun: "work", publicHref: null, onHistory: noop }).map((item) => item.label)).toEqual(["History"]);
  });
});

describe("the record header", () => {
  it("draws Back to the list, the kind, the name, the band stripe, the links through the index and the menu", () => {
    render(
      <RecordHeader
        kind="Show"
        name="1980-01-02, Invented Hall"
        stripe="band-roadhog band-stripe"
        steps={{ label: "Shows in this list", noun: "show", previous: null, next: { href: "/admin/shows/8?year=1980&sort=newest", label: "Show 1980-01-03" } }}
        menu={{ noun: "show", publicHref: null, onHistory: noop }}
      />,
    );
    expect(screen.getByRole("link", { name: "Back to Shows" }).getAttribute("href")).toBe("/admin/shows?year=1980&sort=newest&at=7");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Edit 1980-01-02, Invented Hall");
    expect(document.querySelector("[data-record-header]")?.className).toContain("band-roadhog band-stripe");
    const nav = screen.getByRole("navigation", { name: "Shows in this list" });
    expect(within(nav).getByRole("link", { name: "Next → show: Show 1980-01-03" }).getAttribute("href")).toBe("/admin/shows/8?year=1980&sort=newest");
    fireEvent.click(screen.getByRole("button", { name: "More for this show" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["History"]);
  });
});
