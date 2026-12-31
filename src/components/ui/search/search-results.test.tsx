import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Found } from "@/lib/data/search";
import type { FoundRecord } from "@/lib/data/public/search-records";
import type { DateShows } from "@/lib/data/public/search-shows";
import { foundSomething, isEmptyFound, SearchResults, type SearchResultsProps } from "./search-results";

// The search results page's parts (HSA-678), on invented records. Its shows are in `tests/db/search-results.test.ts`.

afterEach(cleanup);

const NOTHING: Found = { date: null, groups: [], events: [], eventsFound: 0, shows: [] };
const page = (over: Partial<SearchResultsProps>) => render(<SearchResults text="field" found={NOTHING} groups={[]} events={[]} best={null} date={null} {...over} />).container;

function town(id: number, region: string, shows: number): FoundRecord {
  return { kind: "place", id, slug: `brookfield-${id}`, href: `/places/brookfield-${id}`, label: "Brookfield", fullName: `Brookfield, ${region}`, kindWord: `Town, ${region}`, isVenue: false, rank: 0, shows, first: null, last: null, firstAt: null, lastAt: null };
}
const groupsOf = (records: FoundRecord[]) => ({ ...NOTHING, groups: [{ kind: "place" as const, items: records }] });

describe("what a search found, for the traffic count (HSA-54)", () => {
  it("says a date with no show found nothing, though its page has something to say", () => {
    const found: Found = { ...NOTHING, date: { words: "July 1978", href: "/shows/1978-07", on: false } };
    expect(isEmptyFound(found)).toBe(false);
    expect(foundSomething(found)).toBe(false);
  });
});

describe("the tables of records found", () => {
  it("tells records of one name apart by their kind and place, most shows first", () => {
    const records = [town(1, "MA", 2), town(2, "OR", 9)];
    const rows = [...page({ found: groupsOf(records), groups: [{ key: "places", heading: "Places", found: 2, records }] }).querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.querySelectorAll("td")[1].textContent)).toEqual(["Town, OR", "Town, MA"]);
    expect(rows[0].querySelector("a")?.getAttribute("href")).toBe("/places/brookfield-2");
  });

  it("says how many records matched when the page lists only some", () => {
    const records = [town(1, "MA", 2)];
    page({ found: groupsOf(records), groups: [{ key: "places", heading: "Places", found: 57, records }] });
    expect(screen.getByText("1 of 57 found")).toBeTruthy();
  });
});

describe("a typed date", () => {
  const date: DateShows = { words: "February 2, 1978", href: "/shows/1978-02-02", on: true, cards: [], counted: new Set(), total: 0, year: { year: 1978, href: "/shows/1978" } };

  it("with no show says so in one line, with a link to its year", () => {
    const container = page({ found: { ...NOTHING, date }, date });
    expect(container.textContent).toBe("No show is known on this date. See all of 1978");
    expect(screen.getByRole("link", { name: "See all of 1978" }).getAttribute("href")).toBe("/shows/1978");
  });
});
