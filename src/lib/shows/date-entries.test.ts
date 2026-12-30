import { describe, expect, it } from "vitest";
import { dateEntries, dateYears, FEW_IN_A_YEAR, type DateEntryShow } from "./date-entries";

// The list of dates (HSA-675; plan log, 2026-12-30, "One design: the list of dates on band and place
// pages"). Invented shows: a band at two invented venues.

const BAND = { name: "Invented Band", slug: "invented-band", isHunterBand: true };
const OTHER = { name: "Other Band", slug: "other-band", isHunterBand: false };
const CLUB = [{ name: "Invented Club", slug: "invented-club" }];
const BARN = [{ name: "Invented Barn", slug: "invented-barn" }];

/** A show of the band at the club in `year`, on day `day` of May, unless `changes` says otherwise. */
const show = (id: number, year: number | null, day = 1, changes: Partial<DateEntryShow> = {}): DateEntryShow => ({
  id,
  date: { dateYear: year, dateMonth: 5, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateCertainty: "CONFIRMED", dateAsWritten: null },
  placeLine: CLUB,
  placeCertainty: "CONFIRMED",
  band: BAND,
  kind: null,
  statusWords: null,
  ...changes,
});

const entries = (shows: DateEntryShow[]) => dateEntries(shows).map((entry) => entry.map((one) => one.id));
const headings = (shows: DateEntryShow[]) => dateYears(shows).map((group) => [group.first, group.last, group.shows.map((one) => one.id)]);

describe("dateEntries: which shows share an entry", () => {
  it("puts shows in a row at one venue in one entry, a setlist or a recording or not", () => {
    expect(entries([show(1, 1978, 1), show(2, 1978, 2), show(3, 1978, 3)])).toEqual([[1, 2, 3]]);
  });

  it("starts a new entry at another venue, and never joins the shows on each side of it", () => {
    expect(entries([show(1, 1978, 1), show(2, 1978, 2, { placeLine: BARN }), show(3, 1978, 3)])).toEqual([[1], [2], [3]]);
  });

  it("keeps a doubtful venue, another band, another kind of show and a status apart", () => {
    expect(entries([show(1, 1978), show(2, 1978, 2, { placeCertainty: "POSSIBLE" })])).toEqual([[1], [2]]);
    expect(entries([show(1, 1978), show(2, 1978, 2, { band: OTHER })])).toEqual([[1], [2]]);
    expect(entries([show(1, 1978), show(2, 1978, 2, { kind: "Studio Session" })])).toEqual([[1], [2]]);
    expect(entries([show(1, 1978), show(2, 1978, 2, { statusWords: "Canceled" })])).toEqual([[1], [2]]);
  });

  it("never joins shows with no known place", () => {
    expect(entries([show(1, 1978, 1, { placeLine: [] }), show(2, 1978, 2, { placeLine: [] })])).toEqual([[1], [2]]);
  });
});

describe("dateYears: the headings", () => {
  it("gives a year with many shows its own heading", () => {
    const many = Array.from({ length: FEW_IN_A_YEAR }, (_, i) => show(10 + i, 1978, i + 1));
    expect(headings([show(1, 1977), ...many, show(2, 1979)])).toEqual([
      [1977, 1977, [1]],
      [1978, 1978, many.map((one) => one.id)],
      [1979, 1979, [2]],
    ]);
  });

  it("joins years next to each other that each have fewer than five shows", () => {
    expect(headings([show(1, 1962), show(2, 1965), show(3, 1965, 2), show(4, 1975)])).toEqual([[1962, 1975, [1, 2, 3, 4]]]);
  });

  it("keeps the shows with no known year under a heading of their own", () => {
    expect(headings([show(1, null), show(2, 1962), show(3, 1963)])).toEqual([
      [null, null, [1]],
      [1962, 1963, [2, 3]],
    ]);
  });
});
