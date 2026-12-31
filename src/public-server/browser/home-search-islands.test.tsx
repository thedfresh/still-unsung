import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FoundTable } from "@/components/ui/search/found-table";
import type { InstantRow } from "@/lib/lists/instant";
import { island } from "@/public-server/stubs/island";
import { prerender, serverPage, startIsland, watchPageLoads } from "@/public-server/browser/island-test-page";
import { pageLoads } from "@/public-server/browser/page-address";

// The search page's tables of records as an island of the plain server (HSA-678): drawn whole with
// no script, then hydrated from its JSON props with no hydration error. Every column sorts in
// place, with no page load and no change of the address. The island code reads the plain-browser
// router parts and link, as `npm run build:public` builds it. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

watchPageLoads();

function row(name: string, rank: number, shows: number, at: number | null): InstantRow {
  const line = `Town, ${name[0]}A`;
  return {
    key: name,
    names: [name],
    cells: { name: [{ text: name, href: `/places/${name.toLowerCase()}` }], kind: line, shows, first: at === null ? "" : `198${at}-01-01`, last: at === null ? "" : `198${at}-02-01` },
    values: { name: rank, kind: rank, shows, first: at, last: at },
    phone: { unit: shows === 1 ? "show" : "shows", line: [{ text: line }] },
  };
}

const ROWS = [row("Ashford", 0, 2, 5), row("Brookfield", 1, 9, 1), row("Carver", 2, 2, null)];
const names = () => [...document.querySelectorAll("main tbody a")].map((link) => link.textContent);
const Island = island("found-table", FoundTable);
const page = () => serverPage(() => prerender(<Island caption="Places" rows={ROWS} />), "found-table", "/search?q=field");

describe("the search page's table of records island", () => {
  it("holds every record's link and kind with no script, most shows first, then by name", async () => {
    await page();
    expect(names()).toEqual(["Brookfield", "Ashford", "Carver"]);
    expect(document.querySelector("main tbody tr")?.textContent).toContain("Town, BA");
  });

  it("has the kind as a column, and under the name on a phone with no column of its own", async () => {
    await page();
    const cells = [...document.querySelectorAll("main tbody tr:first-child td")];
    expect(cells[1].className).toContain("max-sm:hidden");
    expect(cells.at(-1)?.className).toContain("sm:hidden");
    expect(cells.at(-1)?.textContent).toBe("Town, BA");
    // The drawing of a phone has no heading words over the records.
    expect(document.querySelector("main table")?.closest(".max-sm\\:\\[\\&_thead\\]\\:hidden")).not.toBeNull();
  });

  it("starts with no hydration error and sorts by every column in place, with no page load", async () => {
    await page();
    await startIsland("found-table", FoundTable);
    const sort = (label: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${label}`) }));
    sort("Name");
    expect(names()).toEqual(["Ashford", "Brookfield", "Carver"]);
    sort("Kind");
    sort("Kind");
    expect(names()).toEqual(["Carver", "Brookfield", "Ashford"]);
    // A record with no show has no date: it stays last both ways.
    sort("First");
    expect(names()).toEqual(["Brookfield", "Ashford", "Carver"]);
    sort("Last");
    expect(names()).toEqual(["Ashford", "Brookfield", "Carver"]);
    sort("Shows");
    expect(names()).toEqual(["Brookfield", "Ashford", "Carver"]);
    expect(pageLoads.assign).not.toHaveBeenCalled();
    expect(pageLoads.replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?q=field");
  });
});
