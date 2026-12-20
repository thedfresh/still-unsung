import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstantTable, type InstantTableProps } from "@/components/ui/list/instant-table";
import { PlaceShowTable, type PlaceShowTableProps } from "@/components/ui/place/place-show-table";
import type { PublicShowLine } from "@/lib/data/public/card-types";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { pageLoads } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// The place page's shows table and the place list's grouped instant table as islands of the
// plain server (HSA-610): drawn whole with no script, then hydrated from their JSON props with no
// hydration error; then they sort in place and write the address. The island code reads the
// plain-browser router parts and link, as `npm run build:public` builds it. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

beforeEach(() => {
  vi.spyOn(pageLoads, "assign").mockImplementation(() => {});
  vi.spyOn(pageLoads, "replace").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** Put the HTML the plain server sends for one island at `address` in the document. */
async function serverPage(html: () => Promise<string>, kind: string, address: string): Promise<void> {
  window.history.replaceState(null, "", address);
  const text = await inRequest(new URL(`http://localhost${address}`), new Headers(), html, { [kind]: `/_public/islands/${kind}.abc.js` });
  document.body.innerHTML = `<main>${text}</main>`;
}

async function prerender(node: React.ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(node);
  let text = "";
  for await (const chunk of prelude) text += chunk;
  return text;
}

const date = { dateYear: 1980, dateMonth: 1, dateDay: 1, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" as const };

function line(id: number, venue: string, band: string | null): PublicShowLine {
  return {
    id,
    slug: `show-${id}`,
    date: { ...date, dateMonth: id },
    timeText: null,
    placeName: venue,
    placeLine: [{ name: venue, slug: `venue-${id}` }, { name: "Invented Town", slug: "invented-town" }],
    placeSlug: `venue-${id}`,
    placeCertainty: "CONFIRMED",
    band: band ? { name: band, slug: null, isHunterBand: false } : null,
    kind: null,
    statusWords: null,
  } as unknown as PublicShowLine;
}

const TABLE: PlaceShowTableProps = {
  rows: [line(1, "Hall C", "Zed Band"), line(2, "Hall A", null), line(3, "Hall B", "Alpha Band")],
  slug: "invented-town",
  caption: "Shows at Invented Town",
  venueColumn: true,
  anchor: "shows-section",
};

const venues = () => [...document.querySelectorAll("tbody tr")].map((row) => /Hall [ABC]/.exec(row.textContent ?? "")?.[0]);

describe("the place shows table island", () => {
  it("is drawn whole in the address's sort, with the no-script sort form and plain data as props", async () => {
    const Island = island("place-show-table", PlaceShowTable);
    await serverPage(() => prerender(<Island {...TABLE} />), "place-show-table", "/places/invented-town?sort=venue&dir=asc");
    const root = document.querySelector('[data-island="place-show-table"]')!;
    expect(JSON.parse(root.nextElementSibling?.textContent ?? "")).toEqual(TABLE);
    expect(venues()).toEqual(["Hall A", "Hall B", "Hall C"]);
    expect(root.querySelector("form")?.getAttribute("action")).toBe("/places/invented-town#shows-section");
    expect(root.querySelector('a[href="/shows/show-1"]')).not.toBeNull();
    // The page's own place is plain text in a venue line; the venue is a link.
    expect(root.querySelector('a[href="/places/invented-town"]')).toBeNull();
    expect(root.querySelector('a[href="/places/venue-1"]')).not.toBeNull();
  });

  it("starts with no hydration error and sorts in place by a heading, writing the address", async () => {
    const Island = island("place-show-table", PlaceShowTable);
    await serverPage(() => prerender(<Island {...TABLE} />), "place-show-table", "/places/invented-town");
    const errors = vi.spyOn(console, "error");
    let started = 0;
    await act(async () => void (started = hydrateIslands("place-show-table", PlaceShowTable)));
    expect(started).toBe(1);
    expect(errors).not.toHaveBeenCalled();
    expect(venues()).toEqual(["Hall C", "Hall A", "Hall B"]);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Band/ })).getByRole("button"));
    expect(venues()).toEqual(["Hall B", "Hall C", "Hall A"]);
    expect(window.location.search).toBe("?sort=band&dir=asc");
    expect(pageLoads.assign).not.toHaveBeenCalled();
  });
});

const LIST: InstantTableProps = {
  path: "/places",
  caption: "Invented venues",
  searchLabel: "Find a place",
  columns: [
    { key: "name", label: "Place", firstDir: "asc" },
    { key: "shows", label: "Shows", firstDir: "desc", align: "end" },
  ],
  rows: [
    { key: "1", names: ["Alpha Hall"], cells: { name: [{ text: "Alpha Hall", href: "/places/alpha-hall" }], shows: 3 }, values: { name: 0, shows: 3 }, group: "10" },
    { key: "2", names: ["Beta Club"], cells: { name: [{ text: "Beta Club", href: "/places/beta-club" }], shows: 5 }, values: { name: 1, shows: 5 }, group: "20" },
  ],
  defaults: { sort: "shows", dir: "desc" },
  noun: ["venue", "venues"],
  groups: {
    heading: "Browse by country",
    items: [
      { key: "10", cell: [{ text: "Northland", href: "/places/northland" }], note: "3 shows", values: { name: 0, shows: 3 } },
      { key: "20", cell: [{ text: "Southland", href: "/places/southland" }], note: "5 shows", values: { name: 1, shows: 5 } },
    ],
  },
  tableHeading: "Every venue",
};

describe("the place list's instant table island, with its countries", () => {
  it("starts with no hydration error, and a search hides a venue and its country in place", async () => {
    vi.useFakeTimers();
    try {
      const Island = island("instant-table", InstantTable);
      await serverPage(() => prerender(<Island {...LIST} />), "instant-table", "/places");
      const errors = vi.spyOn(console, "error");
      await act(async () => void hydrateIslands("instant-table", InstantTable));
      expect(errors).not.toHaveBeenCalled();
      const main = document.querySelector("main")!;
      expect(within(main).getByRole("link", { name: "Northland" })).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Find a place"), { target: { value: "beta" } });
      await act(async () => void vi.runAllTimers());
      expect(within(main).queryByRole("link", { name: "Northland" })).toBeNull();
      expect(within(main).getByRole("link", { name: "Southland" })).toBeTruthy();
      expect(window.location.search).toBe("?q=beta");
      expect(pageLoads.replace).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
