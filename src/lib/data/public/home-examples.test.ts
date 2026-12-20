import { describe, expect, it } from "vitest";
import { homeSearchExamples } from "./home-examples";
import type { PublicTimelineCard } from "./card-types";

// Invented shows: only the fields the function reads.
function card(over: { year?: number | null; month?: number | null; day?: number | null; song?: string; place?: string | null; band?: string | null }): PublicTimelineCard {
  const { year = 1990, month = 4, day = 2, song, place = null, band = null } = over;
  return {
    date: { dateYear: year, dateMonth: month, dateDay: day, dateAsWritten: null, dateCertainty: "CONFIRMED" },
    placeName: place,
    band: band ? { name: band, slug: null, isHunterBand: true } : null,
    lines: { sets: [{ line: song ? [{ id: 1, titles: [{ id: 2, title: "Title not public", href: null }, { id: 1, title: song, href: "/songs/invented" }] }] : [] }], notes: [], talk: [] },
  } as unknown as PublicTimelineCard;
}

describe("homeSearchExamples", () => {
  it("gives the date, song, place and band of the shows, each from the first show that has it", () => {
    const shows = [card({ song: "Invented Song", place: null }), card({ year: 1985, month: 6, day: 9, place: "Invented Hall", band: "Invented Band" })];
    expect(homeSearchExamples(shows)).toEqual(["1990-04-02", "Invented Song", "Invented Hall", "Invented Band"]);
  });

  it("leaves out what no show has, and repeats nothing", () => {
    expect(homeSearchExamples([card({ place: "Same", band: "Same" })])).toEqual(["1990-04-02", "Same"]);
  });

  it("gives nothing when there is no show", () => {
    expect(homeSearchExamples([])).toEqual([]);
  });
});
