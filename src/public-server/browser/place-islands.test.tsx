import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InstantTable, type InstantTableProps } from "@/components/ui/list/instant-table";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { pageLoads } from "@/public-server/browser/page-address";
import { island } from "@/public-server/stubs/island";
import { prerender, serverPage, watchPageLoads } from "@/public-server/browser/island-test-page";

// The place list's grouped instant table as an island of the plain server (HSA-610): drawn whole
// with no script, then hydrated from its JSON props with no hydration error; then it sorts in
// place and writes the address. The island code reads the
// plain-browser router parts and link, as `npm run build:public` builds it. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

watchPageLoads();

const LIST: InstantTableProps = {
  path: "/places",
  caption: "Invented venues",
  searchLabel: "Find a place",
  columns: [
    { key: "name", label: "Place", firstDir: "asc" },
    { key: "shows", label: "Shows", firstDir: "desc", align: "end" },
  ],
  rows: [
    { key: "1", names: ["Alpha Hall", "Northtown"], cells: { name: [{ text: "Alpha Hall", href: "/places/alpha-hall" }], shows: 3 }, values: { name: 0, shows: 3 } },
    { key: "2", names: ["Beta Club", "Southtown"], cells: { name: [{ text: "Beta Club", href: "/places/beta-club" }], shows: 5 }, values: { name: 1, shows: 5 } },
  ],
  defaults: { sort: "shows", dir: "desc" },
  picks: [{ name: "country", label: "Country", find: "Find a country", options: [{ value: "northland", label: "Northland" }] }],
  noun: ["venue", "venues"],
};

describe("the place list's instant table island, one plain list (HSA-673)", () => {
  it("starts with no hydration error, has the Country pill and no browse block, and a search hides a venue in place", async () => {
    vi.useFakeTimers();
    try {
      const Island = island("instant-table", InstantTable);
      await serverPage(() => prerender(<Island {...LIST} />), "instant-table", "/places");
      const errors = vi.spyOn(console, "error");
      await act(async () => void hydrateIslands("instant-table", InstantTable));
      expect(errors).not.toHaveBeenCalled();
      const main = document.querySelector("main")!;
      expect(within(main).getByRole("button", { name: "Country" })).toBeTruthy();
      expect(within(main).queryByRole("heading")).toBeNull();
      expect(within(main).getByRole("link", { name: "Alpha Hall" })).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Find a place"), { target: { value: "south" } });
      await act(async () => void vi.runAllTimers());
      expect(within(main).queryByRole("link", { name: "Alpha Hall" })).toBeNull();
      expect(within(main).getByRole("link", { name: "Beta Club" })).toBeTruthy();
      expect(window.location.search).toBe("?q=south");
      expect(pageLoads.replace).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
