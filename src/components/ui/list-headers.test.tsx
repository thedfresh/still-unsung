import { cleanup, render, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BandsHeader } from "@/components/ui/band/bands-page";
import { bandListTiles, placeListTiles, showListHeading, songListTiles } from "@/components/ui/list/list-facts";
import { ListFacts } from "@/components/ui/list/list-header";
import { ListHero } from "@/components/ui/list/list-hero";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { SHOWS_DESCRIPTION } from "@/components/ui/show/shows-page";
import { PLACES_DESCRIPTION } from "@/components/ui/place/places-page";
import { BAND_LIST_WORDS, LIST_FACT_LABELS, SONG_LIST_WORDS } from "@/lib/data/wording";
import { yearPeriod } from "@/lib/shows/period";
import { bandListFacts, NO_BROWSER_FILTER, type ShowFlags } from "@/lib/shows/show-filters";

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
    const { container, getByRole } = render(<ListHero heading={showListHeading(FLAGS, NO_BROWSER_FILTER)} />);
    const hero = container.querySelector("[data-band-hero]")!;
    expect(hero.classList).toContain("band-robert-hunter");
    expect(within(hero as HTMLElement).getByRole("heading", { level: 1 }).textContent).toBe("Shows");
    // The one-row header (HSA-681): the title in the band's ink, no empty breadcrumb row, and the double line at its foot.
    expect(hero.hasAttribute("data-list-header")).toBe(true);
    expect(getByRole("heading", { level: 1 }).className).toContain("text-band-ink");
    expect(getByRole("heading", { level: 1 }).className).not.toContain("text-record");
    expect(container.querySelector('[aria-hidden="true"].min-h-6')).toBeNull();
    expect(hero.querySelector(":scope > .border-y.border-band-bar")).not.toBeNull();
    expect(container.querySelector("[data-key-facts]")!.className).toContain("divide-band-bar");
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(facts(container)).toEqual(["4 Shows", "2 Setlists", "2 With a recording", "1977–1980 Years"]);
    // No standing line under the title.
    expect(container.textContent).not.toContain("known to have played");
  });

  it("names a year under the breadcrumb Shows, and counts only that year's shows", () => {
    const { container, getByRole } = render(<ListHero heading={showListHeading(FLAGS, { ...NO_BROWSER_FILTER, dates: yearPeriod(1978) })} />);
    expect(getByRole("heading", { level: 1 }).textContent).toBe("1978");
    expect(within(getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Shows" }).getAttribute("href")).toBe("/shows");
    expect(facts(container)).toEqual(["2 Shows", "1 Setlist", "1 With a recording"]);
  });

  it("puts the breadcrumb before the title and the ‹ › steps beside it, in the title's row (HSA-681)", () => {
    const { getByRole } = render(<ListHero heading={showListHeading(FLAGS, { ...NO_BROWSER_FILTER, dates: yearPeriod(1978) })} />);
    const title = getByRole("heading", { level: 1 });
    const row = title.parentElement!;
    const crumbs = getByRole("navigation", { name: "Breadcrumb" });
    expect(crumbs.parentElement).toBe(row);
    expect(row.firstElementChild).toBe(crumbs);
    expect(row.contains(getByRole("link", { name: "Before: 1977" }))).toBe(true);
    expect(row.contains(getByRole("link", { name: "After: 1980" }))).toBe(true);
    expect(title.nextElementSibling!.contains(getByRole("link", { name: "After: 1980" }))).toBe(true);
    // The trail's last step is for a screen reader only: the title beside it names the page.
    expect(crumbs.querySelector('[aria-current="page"]')!.className).toBe("sr-only");
  });

  it("draws no breadcrumb and no steps with no filter", () => {
    const { container, queryByRole } = render(<ListHero heading={showListHeading(FLAGS, NO_BROWSER_FILTER)} />);
    expect(queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();
    expect(container.querySelector('a[rel="prev"], a[rel="next"]')).toBeNull();
  });
});

describe("the Bands facts", () => {
  it("count each show once: solo, with a band, guest appearances", () => {
    const counts = bandListFacts([
      { band: { slug: "robert-hunter", isHunterBand: true }, shows: 2, first: 1977 },
      { band: { slug: "comfort", isHunterBand: true }, shows: 1, first: 1978 },
      // An early band not flagged as his is under "Early and ad hoc bands", so it is no guest appearance.
      { band: { slug: "invented-early-band", isHunterBand: false }, shows: 4, first: 1962 },
      { band: { slug: "invented-guest-band", isHunterBand: false }, shows: 1, first: 1980 },
      { band: undefined, shows: 1, first: null },
    ]);
    expect(counts).toEqual({ solo: 2, withBand: 6, guest: 1 });
    const { container } = render(<ListFacts tiles={bandListTiles(counts)} />);
    expect(facts(container)).toEqual(["2 Solo shows", "6 With a band", "1 Guest appearance"]);
  });

  it("are the header's facts, beside the title Bands", () => {
    const { container, getByRole } = render(<BandsHeader facts={<ListFacts tiles={bandListTiles({ solo: 542, withBand: 250, guest: 17 })} />} />);
    expect(getByRole("heading", { level: 1 }).textContent).toBe("Bands");
    expect(facts(container)).toEqual(["542 Solo shows", "250 With a band", "17 Guest appearances"]);
  });

  it("name the guest section with the same words as the fact", () => {
    expect(BAND_LIST_WORDS.sitIn).toBe(LIST_FACT_LABELS.guest);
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
  it("draws the title of every record page and search: no page draws its own large title", () => {
    const ui = join(__dirname);
    for (const file of ["record/record-page.tsx", "search/search-page.tsx"]) {
      const text = readFileSync(join(ui, file), "utf8");
      expect(text, file).toContain("<PageHero");
      expect(text, file).not.toMatch(/<h1 className/);
      expect(text, file).not.toContain("<BandHero");
    }
  });

  it("draws the header of Shows, Songs, Places and Bands: one shared one-row header (HSA-681)", () => {
    const ui = join(__dirname);
    for (const file of ["list/list-hero.tsx", "song/songs-page.tsx", "place/places-page.tsx", "band/bands-page.tsx"]) {
      const text = readFileSync(join(ui, file), "utf8");
      expect(text, file).toContain("<ListHeader");
      expect(text, file).not.toContain("<PageHero");
      expect(text, file).not.toMatch(/<h1 className/);
    }
  });

  it("puts a long title in the smaller size", () => {
    const { getByRole } = render(<PageHero theme="band-robert-hunter" name="An invented search of more than thirty letters" />);
    expect(getByRole("heading", { level: 1 }).className).toContain("text-title");
  });
});
