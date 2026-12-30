import { cleanup, render, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { placeListTiles, songListTiles } from "@/components/ui/list/list-facts";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { SHOWS_DESCRIPTION, ShowsHeader } from "@/components/ui/show/shows-page";
import { PLACES_DESCRIPTION } from "@/components/ui/place/places-page";
import { SONG_LIST_WORDS } from "@/lib/data/wording";
import { yearPeriod } from "@/lib/shows/period";
import { NO_BROWSER_FILTER, type ShowFlags } from "@/lib/shows/show-filters";

// HSA-670: Shows, a year, search results, Songs and Places have the record pages' tinted header,
// large title and one row of key facts, drawn by the record pages' own part (`PageHero`). Their old
// intro lines are gone from the page and kept in the description for search engines.
afterEach(cleanup);

const show = (id: number, year: number, facts: Partial<ShowFlags> = {}): ShowFlags => ({ id, year, month: null, day: null, group: "robert-hunter", kind: "other", spoken: false, rec: false, setlist: false, ...facts });
const FLAGS = [show(1, 1977, { setlist: true }), show(2, 1978, { setlist: true, rec: true }), show(3, 1978), show(4, 1980, { rec: true })];
const SPAN = { first: 1977, last: 1980 };

/** The key facts as "figure label" pairs, in order. */
function facts(container: HTMLElement): string[] {
  const list = container.querySelector("[data-key-facts]")!;
  return [...list.children].map((item) => `${item.querySelector("dd")!.textContent} ${item.querySelector("dt")!.textContent}`);
}

describe("the Shows header", () => {
  it("is the tinted header with the title Shows and the facts of every listed show", () => {
    const { container, getByRole } = render(<ShowsHeader flags={FLAGS} span={SPAN} filter={NO_BROWSER_FILTER} />);
    const hero = container.querySelector("[data-band-hero]")!;
    expect(hero.classList).toContain("band-robert-hunter");
    expect(within(hero as HTMLElement).getByRole("heading", { level: 1 }).textContent).toBe("Shows");
    expect(getByRole("heading", { level: 1 }).className).toContain("text-record");
    expect(facts(container)).toEqual(["4 Shows", "2 Setlists", "2 With a recording", "1977–1980 Years"]);
    // No standing line under the title.
    expect(container.textContent).not.toContain("known to have played");
  });

  it("names a year under the breadcrumb Shows, and counts only that year's shows", () => {
    // The other filters of the address do not change the header yet (HSA-674 names them).
    const { container, getByRole } = render(<ShowsHeader flags={FLAGS} span={SPAN} filter={{ ...NO_BROWSER_FILTER, rec: true, dates: yearPeriod(1978) }} />);
    expect(getByRole("heading", { level: 1 }).textContent).toBe("1978");
    expect(within(getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Shows" }).getAttribute("href")).toBe("/shows");
    expect(facts(container)).toEqual(["2 Shows", "1 Setlist", "1 With a recording"]);
  });
});

describe("the Songs and Places facts", () => {
  it("count the songs with a play, the setlists and the years; the venues, towns and countries", () => {
    const songs = render(<FactTiles tiles={songListTiles(1234, { shows: 4, setlists: 2, recordings: 2 }, SPAN)} />);
    expect(facts(songs.container)).toEqual(["1,234 Songs", "2 Setlists", "1977–1980 Years"]);
    cleanup();
    const places = render(<FactTiles tiles={placeListTiles({ venues: 12, towns: 5, countries: 1 })} />);
    expect(facts(places.container)).toEqual(["12 Venues", "5 Towns", "1 Country"]);
  });
});

describe("the descriptions", () => {
  it("keep the old intro lines for search engines", () => {
    expect(SHOWS_DESCRIPTION).toContain("Every show Robert Hunter is known to have played.");
    expect(SONG_LIST_WORDS.description).toContain("Every song and instrumental Hunter performed");
    expect(SONG_LIST_WORDS.description).toContain("A song counts once per show; fragments and teases do not count.");
    expect(PLACES_DESCRIPTION).toContain("Every venue in the archive, and the towns, regions and countries around them");
    expect(PLACES_DESCRIPTION).toContain("A count of shows includes the places inside.");
  });
});

describe("one header part", () => {
  it("draws the title of every record and list page: no page draws its own large title", () => {
    const ui = join(__dirname);
    for (const file of ["record/record-page.tsx", "list/list-hero.tsx", "song/songs-page.tsx", "place/places-page.tsx", "search/search-page.tsx"]) {
      const text = readFileSync(join(ui, file), "utf8");
      expect(text, file).toContain("<PageHero");
      expect(text, file).not.toMatch(/<h1 className/);
      expect(text, file).not.toContain("<BandHero");
    }
  });

  it("puts a long title in the smaller size", () => {
    const { getByRole } = render(<PageHero theme="band-robert-hunter" name="An invented search of more than thirty letters" />);
    expect(getByRole("heading", { level: 1 }).className).toContain("text-title");
  });
});
