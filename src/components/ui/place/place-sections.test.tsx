import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { PlaceShowLine, PublicPlaceName, PublicPlacePage } from "@/lib/data/public/place-types";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { inventedDate, prerender } from "@/public-server/browser/island-test-page";
import { PlaceNameLines, PlaceShows, placeKeyFacts, placeNotes, showsByYear } from "./place-sections";

// The place page by its size (HSA-665): a venue with 0, 1, 2, 5, 6 and 20 shows, a town with one
// show and with several, a show under another name, and the three kinds of name line. The table
// island is the table itself here (`island`). All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));
// The text renderer reads the database for its links; these tests have none.
vi.mock("@/components/ui/public-text", () => ({ PublicText: ({ source, leading }: { source: string; leading?: ReactNode }) => <p>{leading}{source}</p> }));

const VENUE = "invented-hall";
const TOWN = "invented-town";

/** Show `id` at the venue: three shows a year from 1978, by one band. */
function row(id: number, over: Partial<PlaceShowLine> = {}): PlaceShowLine {
  const year = 1978 + Math.floor((id - 1) / 3);
  return {
    id,
    slug: `show-${id}`,
    date: { ...inventedDate(((id - 1) % 3) + 1), dateYear: year },
    timeText: null,
    placeName: "Invented Hall",
    placeLine: [
      { name: "Invented Hall", slug: VENUE },
      { name: "Invented Town", slug: TOWN },
    ],
    placeSlug: VENUE,
    placeCertainty: "CONFIRMED",
    band: { name: "Invented Band", slug: null, isHunterBand: true },
    kind: null,
    statusWords: null,
    tookPlace: true,
    statusDoubt: null,
    hasRecording: false,
    otherName: null,
    ...over,
  };
}

const label = (show: PlaceShowLine): PublicShowLabel => ({ id: show.id, slug: show.slug, date: show.date, placeName: show.placeName, placeLine: show.placeLine, placeCertainty: show.placeCertainty, timeText: null });

/** A place page with `count` shows: a venue, or with `town` the town above it. */
function place(count: number, over: Partial<PublicPlacePage> = {}, rows = Array.from({ length: count }, (_, i) => row(i + 1))): PublicPlacePage {
  return {
    id: 1,
    slug: VENUE,
    name: "Invented Hall",
    kind: "hall",
    isVenue: true,
    chain: [],
    line: [],
    names: [],
    pageText: null,
    directShows: rows.length,
    totalShows: rows.length,
    first: rows[0] ? label(rows[0]) : null,
    last: rows.at(-1) ? label(rows.at(-1)!) : null,
    firstYear: rows[0]?.date.dateYear ?? null,
    lastYear: rows.at(-1)?.date.dateYear ?? null,
    children: [],
    shows: { rows },
    notes: [],
    writtenAbout: [],
    mentionedIn: [],
    links: [],
    updatedAt: new Date(0),
    ...over,
  };
}

const town = (rows: PlaceShowLine[]) => place(rows.length, { slug: TOWN, name: "Invented Town", kind: "city", isVenue: false }, rows);

async function draw(page: PublicPlacePage): Promise<HTMLElement> {
  const root = document.createElement("div");
  root.innerHTML = await prerender(<PlaceShows place={page} />);
  return root;
}

const dateRows = (root: HTMLElement) => [...root.querySelectorAll("tbody tr")];

describe("a venue's shows, by their number", () => {
  it("none: the empty line, and no key facts", async () => {
    const root = await draw(place(0));
    expect(root.textContent).toContain("No show here is listed yet.");
    expect(root.querySelector("table")).toBeNull();
    expect(placeKeyFacts(place(0))).toEqual([]);
  });

  it("one: the feature block under \"One show\", with the date and the band, and no key facts", async () => {
    const root = await draw(place(1));
    expect(root.querySelector("h2")?.textContent).toBe("One show");
    const block = root.querySelector("[data-feature-block]")!;
    expect(block.textContent).toContain("January 1, 1978");
    expect(block.textContent).toContain("Invented Band");
    // A venue's own block does not repeat the venue.
    expect(block.textContent).not.toContain("Invented Hall");
    expect(root.querySelector("table")).toBeNull();
    expect(placeKeyFacts(place(1))).toEqual([]);
  });

  it.each([2, 5])("%i: a plain list, one show to a line, with no year headings and no key facts", async (count) => {
    const root = await draw(place(count));
    expect(root.querySelector("h2")?.textContent).toBe("Shows");
    expect(root.querySelectorAll("h3")).toHaveLength(0);
    expect(root.querySelectorAll("table")).toHaveLength(1);
    expect(dateRows(root)).toHaveLength(count);
    for (const one of dateRows(root)) expect(one.querySelectorAll("time")).toHaveLength(1);
    expect(placeKeyFacts(place(count))).toEqual([]);
  });

  it("6: the key facts, and the shows by year in one column", async () => {
    const page = place(6);
    expect(placeKeyFacts(page)).toEqual([
      { label: "Shows", value: "6" },
      { label: "Years", value: "1978–1979" },
    ]);
    const root = await draw(page);
    expect([...root.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["1978", "1979"]);
    expect([...root.querySelectorAll("table")].map((t) => t.getAttribute("aria-label"))).toEqual(["Shows in 1978", "Shows in 1979"]);
    expect(dateRows(root)).toHaveLength(6);
    for (const one of dateRows(root)) expect(one.querySelectorAll("time")).toHaveLength(1);
    expect(root.querySelector(".lg\\:columns-2")).toBeNull();
    // The total is the key fact, not in the section.
    expect(root.textContent).not.toMatch(/\b6\b/);
  });

  it("20: the year groups run in two columns on a wide screen, and a year does not break", async () => {
    const root = await draw(place(20));
    expect(root.querySelector(".lg\\:columns-2")).not.toBeNull();
    const groups = [...root.querySelectorAll("[data-year-group]")];
    expect(groups).toHaveLength(7);
    for (const group of groups) expect(group.className).toContain("break-inside-avoid");
  });

  it("20 in one year: one column, so no column is empty", async () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(i + 1, { date: { ...inventedDate((i % 28) + 1), dateYear: 1976 } }));
    expect((await draw(place(20, {}, rows))).querySelector(".lg\\:columns-2")).toBeNull();
  });

  it("keeps the show order and puts a show with no year, first in that order, in the last group", () => {
    const undated = row(9, { date: { ...inventedDate(1), dateYear: null, dateMonth: null, dateDay: null } });
    expect(showsByYear([undated, row(1), row(4)]).map((group) => group.year)).toEqual(["1978", "1979", "Year not known"]);
  });

  it("marks a show under another name, and still marks an unusual show type", async () => {
    const rows = [row(1), row(2, { otherName: "The Invented Door" }), row(3, { kind: "Studio Session" })];
    const root = await draw(place(3, {}, rows));
    const [plain, renamed, studio] = dateRows(root).map((one) => one.textContent ?? "");
    expect(plain).not.toContain(" as ");
    expect(renamed).toContain("Invented Band as The Invented Door");
    expect(studio).toContain("Studio session");
  });

  it("names Early and Late in the date", async () => {
    const root = await draw(place(2, {}, [row(1, { timeText: "Early" }), row(2, { timeText: "Late" })]));
    expect(dateRows(root).map((one) => one.querySelector("th")?.textContent)).toEqual(["1978-01-01 (Early)", "1978-02-01 (Late)"]);
  });
});

describe("a town's shows", () => {
  const atClub = (id: number) => row(id, { placeName: "Invented Club", placeSlug: "invented-club", placeLine: [{ name: "Invented Club", slug: "invented-club" }, { name: "Invented Town", slug: TOWN }] });

  it("one: the feature block names the venue", async () => {
    const root = await draw(town([atClub(1)]));
    expect(root.querySelector("h2")?.textContent).toBe("One show");
    const block = root.querySelector("[data-feature-block]")!;
    expect(block.querySelector('a[href="/places/invented-club"]')?.textContent).toBe("Invented Club");
    // The venue once: its line names it, so the band does not say "at" it again.
    expect(block.textContent?.match(/Invented Club/g)).toHaveLength(1);
    expect(block.textContent).toContain("Invented Band");
  });

  it("several: the table that sorts, with the venue of each show, only as wide as it needs", async () => {
    const root = await draw(town([row(1), atClub(2), row(3)]));
    const section = root.querySelector("section")!;
    expect(section.className).toContain("w-fit");
    expect([...root.querySelectorAll("thead th, [role=columnheader]")].map((th) => th.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Venue")]));
    expect([...root.querySelectorAll('a[href="/places/invented-club"]')].map((a) => a.textContent)).toEqual(["Invented Club"]);
    expect(root.querySelector('form[action$="#shows-section"]')).not.toBeNull();
    expect(root.querySelectorAll("h3")).toHaveLength(0);
  });
});

describe("the names of a place, in the header", () => {
  const name = (id: number, over: Partial<PublicPlaceName>): PublicPlaceName => ({ id, name: `Name ${id}`, main: false, shows: 0, firstYear: null, lastYear: null, notes: [], ...over });
  const lines = async (names: PublicPlaceName[]) => {
    const root = document.createElement("div");
    root.innerHTML = await prerender(<PlaceNameLines names={names} />);
    return [...root.querySelectorAll("[data-other-name]")].map((one) => one.textContent?.trim());
  };

  it("one name: no line, and its note goes with the other notes", async () => {
    const only = name(1, { main: true, shows: 4, notes: [{ id: 7, body: "A note on the one name." }] });
    expect(await lines([only])).toEqual([]);
    expect(placeNotes({ notes: [{ id: 6, body: "A place note." }], names: [only] }).map((note) => note.body)).toEqual(["A place note.", "A note on the one name."]);
  });

  it("a name that no show uses: \"Also called\"", async () => {
    expect(await lines([name(1, { main: true, shows: 3 }), name(2, { name: "Invented Ballroom" })])).toEqual(["Also called Invented Ballroom"]);
  });

  it("a name that shows use: \"Called … in\" or \"from … to\", from the shows, and its note in the same block", async () => {
    const once = name(2, { name: "The Invented Door", shows: 2, firstYear: 1981, lastYear: 1981, notes: [{ id: 8, body: "after its owner changed" }] });
    const span = name(3, { name: "Invented Annex", shows: 4, firstYear: 1981, lastYear: 1983 });
    expect(await lines([name(1, { main: true, shows: 3 }), once, span])).toEqual(["Called The Invented Door in 1981, after its owner changed", "Called Invented Annex from 1981 to 1983"]);
  });
});
