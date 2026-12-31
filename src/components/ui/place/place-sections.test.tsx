import type { ReactNode } from "react";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlaceShowLine, PublicPlaceName, PublicPlacePage } from "@/lib/data/public/place-types";
import type { ListedShows } from "@/lib/data/public/card-types";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import type { PublicSet } from "@/lib/data/public/show-types";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
import { placeBar, type RecordFilters } from "@/lib/shows/record-bars";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { set, song } from "@/lib/shows/test-objects";
import { inventedDate, prerender } from "@/public-server/browser/island-test-page";
import { PlaceNameLines, PlaceShows, placeKeyFacts, placeNotes, placeTabbed } from "./place-sections";

// The place page by its size (HSA-665, HSA-676; drawings `ShadyGrove`, `West165th`, `SanFrancisco`):
// a venue with 0, 1, 5 and 6 shows, a show under another name and at a place inside the venue, a
// town with several venues, and the three kinds of name line. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));
// The text renderer reads the database for its links; these tests have none.
vi.mock("@/components/ui/public-text", () => ({ PublicText: ({ source, leading }: { source: string; leading?: ReactNode }) => <p>{leading}{source}</p> }));

afterEach(cleanup);

const VENUE = "invented-hall";
const TOWN = "invented-town";
const HALL_ID = 1;
const BAND = { name: "Invented Band", slug: "invented-band", isHunterBand: true };
const SETLIST = [set([song(1, "Invented Song", { workSlug: "invented-song" })])];

/** Show `id` at the venue: three shows a year from 1978, by one band, with no setlist unless `over` says otherwise. */
function row(id: number, over: Partial<PlaceShowLine> & { sets?: PublicSet[] } = {}): PlaceShowLine {
  const { sets = [], ...rest } = over;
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
    placeCertainty: "CONFIRMED",
    band: BAND,
    kind: null,
    statusWords: null,
    tookPlace: true,
    statusDoubt: null,
    hasRecording: false,
    lines: buildShowSetlist(sets),
    listed: hasSetlist(sets),
    placeId: HALL_ID,
    otherName: null,
    ...rest,
  };
}

/** The facts of a row, as the pill row reads them. */
const flagOf = (one: PlaceShowLine): ShowFlags => ({ id: one.id, year: one.date.dateYear, month: 1, day: 1, group: "ad-hoc", kind: "other", spoken: false, rec: one.hasRecording, setlist: one.listed });

const label = (show: PlaceShowLine): PublicShowLabel => ({ id: show.id, slug: show.slug, date: show.date, placeName: show.placeName, placeLine: show.placeLine, placeCertainty: show.placeCertainty, timeText: null });

/** A place page with its shows, as the page reads both. */
type Page = PublicPlacePage & { shows: ListedShows<PlaceShowLine> };

/** A place page with `count` shows: a venue, or with `town` the town above it. */
function place(count: number, over: Partial<PublicPlacePage> = {}, rows = Array.from({ length: count }, (_, i) => row(i + 1))): Page {
  const years = rows.flatMap((one) => one.date.dateYear ?? []);
  return {
    id: HALL_ID,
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
    firstYear: years[0] ?? null,
    lastYear: years.at(-1) ?? null,
    venues: [],
    listed: rows.map((one) => ({ showId: one.id, placeId: one.placeId, otherName: one.otherName })),
    shows: { rows, flags: rows.map(flagOf), span: years.length > 0 ? { first: years[0], last: years.at(-1)! } : null },
    notes: [],
    writtenAbout: [],
    mentionedIn: [],
    links: [],
    updatedAt: new Date(0),
    ...over,
  };
}

/** The venues of a town as the loader gives them: most shows first. */
const VENUES = [
  { id: 2, slug: "invented-club", name: "Invented Club", kind: "club", shows: 3 },
  { id: 3, slug: "invented-barn", name: "Invented Barn", kind: "barn", shows: 2 },
  { id: 4, slug: "invented-park", name: "Invented Park", kind: "park", shows: 1 },
];

const town = (rows: PlaceShowLine[]) => place(rows.length, { id: 9, slug: TOWN, name: "Invented Town", kind: "city", isVenue: false, venues: VENUES }, rows);

/** The page's filter row, with the server's filters off, or the shows they leave (`passing`). */
function filtersOf(page: PublicPlacePage, view: "dates" | "setlists", passing: number[] | null = null): RecordFilters | null {
  const bar = placeBar(page, view);
  return bar && { bar, links: NO_LINK_FILTERS, passing: passing && new Set(passing) };
}

const shows = (page: Page, view: "dates" | "setlists" = "dates", passing: number[] | null = null) => (
  // A page with a few shows has no tabs: its list is the setlists (`getPublicPlaceShows`).
  <PlaceShows place={page} list={{ kind: placeTabbed(page) ? view : "setlists", shows: page.shows }} filters={filtersOf(page, view, passing)} />
);
const keyFacts = (page: Page) => placeKeyFacts(page, page.shows);
const draw = (page: Page, view: "dates" | "setlists" = "dates", passing: number[] | null = null) => render(shows(page, view, passing)).container;

describe("a venue's shows, by their number", () => {
  it("none: the empty line, and no key facts", () => {
    expect(draw(place(0)).textContent).toContain("No show here is listed yet.");
    expect(keyFacts(place(0))).toEqual([]);
  });

  it.each([1, 5])("%i: no tabs and no key facts; the shows with their setlists, with no filter bar", (count) => {
    const rows = Array.from({ length: count }, (_, i) => row(i + 1, { sets: SETLIST }));
    const page = place(count, {}, rows);
    expect(placeTabbed(page)).toBe(false);
    expect(keyFacts(page)).toEqual([]);
    const root = draw(page);
    expect(root.querySelectorAll("li.show-line")).toHaveLength(count);
    expect(root.textContent).toContain("Invented Song");
    expect(root.querySelector(".band-dates")).toBeNull();
    expect(within(root).queryByRole("search")).toBeNull();
  });

  it("6: the key facts, and on the Shows tab the band at the left with its dates across, one row a band in each year", () => {
    const rows = [row(1, { sets: SETLIST, hasRecording: true }), row(2), row(3), row(4), row(5, { band: { name: "Other Band", slug: "other-band", isHunterBand: true } }), row(6)];
    const page = place(6, {}, rows);
    expect(placeTabbed(page)).toBe(true);
    expect(keyFacts(page)).toEqual([
      { label: "Shows", value: "6" },
      { label: "Setlist", value: "1" },
      { label: "With a recording", value: "1" },
      { label: "Years", value: "1978–1979" },
    ]);
    const root = draw(page);
    // Years with a few shows join under one heading (`dateYears`), as on the band page.
    expect([...root.querySelectorAll(".line-group h2")].map((h) => h.textContent)).toEqual(["1978–1979"]);
    const bands = [...root.querySelectorAll("li.band-dates")].map((one) => [one.querySelector("p")?.textContent, one.querySelectorAll("ul > li").length]);
    expect(bands).toEqual([
      ["Invented Band", 5],
      ["Other Band", 1],
    ]);
    expect(within(root).queryByRole("search")).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\s+songs?\b/i);
  });

  it("says when a show used another name of the venue, or was at a place inside it", () => {
    const rows = [row(1), row(2, { otherName: "The Invented Door" }), row(3, { placeId: 2, placeName: "Invented Annex" }), row(4), row(5), row(6)];
    const dates = [...draw(place(6, {}, rows)).querySelectorAll("li.band-dates ul > li")].map((one) => one.textContent ?? "");
    expect(dates[0]).not.toMatch(/ (as|at) /);
    expect(dates[1]).toContain("as The Invented Door");
    expect(dates[2]).toContain("at Invented Annex");
  });

  it("the Full setlists tab has the filter bar over the shows with their setlists, and no song counts", () => {
    const rows = Array.from({ length: 6 }, (_, i) => row(i + 1, { sets: SETLIST }));
    const root = draw(place(6, {}, rows), "setlists");
    expect(within(root).getByRole("search")).toBeTruthy();
    expect(root.querySelectorAll("li.show-line").length).toBeGreaterThan(0);
    expect(root.textContent).not.toMatch(/\d+\s+songs?\b/i);
  });
});

describe("a town's shows", () => {
  const at = (id: number, venue: string, placeId: number) =>
    row(id, { placeId, placeName: venue, placeLine: [{ name: venue, slug: venue.toLowerCase().replace(/ /g, "-") }, { name: "Invented Town", slug: TOWN }] });
  const rows = [at(1, "Invented Club", 2), at(2, "Invented Club", 2), at(3, "Invented Barn", 3), at(4, "Invented Barn", 3), at(5, "Invented Park", 4), at(6, "Invented Club", 2)];

  it("6: the key facts count the venues before the years", () => {
    expect(keyFacts(town(rows)).map((tile) => tile.label)).toEqual(["Shows", "Setlists", "With a recording", "Venues", "Years"]);
    expect(keyFacts(town(rows)).find((tile) => tile.label === "Venues")?.value).toBe("3");
  });

  it("6: the Shows tab is the list of dates, with the venue as a link and the band, and the town left out of each line", () => {
    const root = draw(town(rows));
    expect(root.querySelectorAll("li.date-entry").length).toBeGreaterThan(0);
    expect(root.querySelector('a[href="/places/invented-club"]')?.textContent).toBe("Invented Club");
    expect(root.querySelector('a[href="/places/invented-town"]')).toBeNull();
    expect(root.textContent).toContain("Invented Band");
    expect(root.textContent).not.toMatch(/\d+\s+songs?\b/i);
  });

  it("the Venue button asks for the venues of this town, and says how many it can search", async () => {
    const answer = [{ value: "invented-club", label: "Invented Club", count: 3 }, { value: "invented-barn", label: "Invented Barn", count: 2 }];
    const ask = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(answer));
    const root = draw(town(rows), "setlists");
    fireEvent.click(within(within(root).getByRole("search")).getByRole("button", { name: "Venue" }));
    expect(await within(root).findByPlaceholderText("Search 2 venues")).toBeTruthy();
    expect(String(ask.mock.calls[0][0])).toBe("/api/show-picks?pick=place&record=place%3Ainvented-town");
    expect(await within(root).findAllByRole("option")).toHaveLength(2);
    ask.mockRestore();
  });

  it("the server's filters leave their shows; the row's total and the key facts stay the town's", () => {
    const root = draw(town(rows), "dates", [3, 4]);
    expect(root.querySelectorAll("[data-show-card]")).toHaveLength(2);
    expect(within(root).getByRole("search").textContent).toContain("of 6");
  });

  it("a pick that finds nothing keeps the row and says that no show matches", () => {
    for (const view of ["dates", "setlists"] as const) {
      const root = draw(town(rows), view, []);
      expect(within(root).getByRole("search")).toBeTruthy();
      expect(root.textContent).toContain("No show matches these filters.");
      expect(root.querySelectorAll("[data-show-card]")).toHaveLength(0);
      cleanup();
    }
  });

  it("a show at the town itself has no link to the page it is on", () => {
    const here = row(7, { placeId: 9, placeName: "Invented Town", placeLine: [{ name: "Invented Town", slug: TOWN }] });
    const place = [...draw(town([...rows, here])).querySelectorAll("[data-place]")].find((one) => one.textContent?.startsWith("Invented Town"));
    expect(place).toBeTruthy();
    expect(place!.querySelector("a")).toBeNull();
  });

  it("the Shows tab has the pill row with its Venue button over the list of dates, and no block of venue links", () => {
    const root = draw(town(rows));
    const bar = within(root).getByRole("search");
    const names = within(bar).getAllByRole("button").map((one) => one.textContent?.trim());
    expect(names.slice(0, 7)).toEqual(["Dates", "Band or player", "Venue", "Song", "Kind of show", "Has a setlist", "Has a recording"]);
    expect(root.querySelector("#inside-place")).toBeNull();
  });

  it("with no JavaScript, every venue is still a link", async () => {
    const html = await prerender(shows(town(rows)));
    const noscript = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1] ?? "";
    for (const slug of ["invented-club", "invented-barn", "invented-park"]) expect(noscript).toContain(`href="/places/${slug}"`);
  });

  it("2: no tabs; the shows with their setlists", async () => {
    const html = await prerender(shows(town(rows.slice(0, 2))));
    expect(html).toContain("show-line");
    expect(html).not.toContain("date-entry");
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
