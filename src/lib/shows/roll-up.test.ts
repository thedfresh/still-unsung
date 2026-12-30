import { describe, expect, it } from "vitest";
import { rollEndText, rolledNoSetlistWords } from "@/lib/data/wording/shows";
import { rollLayout, rolledIds, rollUp, rollUpStyle, type RollUpShow } from "./roll-up";

// The roll-up of the show list (HSA-671; plan log, 2026-12-30, "One design: the row of a show with
// its setlist, and the roll-up"). Invented shows: a band at an invented club, on days of May 1978.

const COMFORT = { name: "Comfort", slug: "comfort", isHunterBand: true };
const ROADHOG = { name: "Roadhog", slug: "roadhog", isHunterBand: true };
const CLUB = [
  { name: "Invented Club", slug: "invented-club" },
  { name: "San Francisco", slug: "san-francisco" },
];
const BARN = [
  { name: "Invented Barn", slug: "invented-barn" },
  { name: "San Francisco", slug: "san-francisco" },
];

/** A show at the club by Comfort on May `day`, with no setlist and no recording, unless `changes` says otherwise. */
const show = (id: number, day: number, changes: Partial<RollUpShow> = {}): RollUpShow => ({
  id,
  date: { dateYear: 1978, dateMonth: 5, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateCertainty: "CONFIRMED", dateAsWritten: null },
  placeLine: CLUB,
  placeCertainty: "CONFIRMED",
  band: COMFORT,
  kind: null,
  statusWords: null,
  listed: false,
  hasRecording: false,
  ...changes,
});

const rows = (shows: RollUpShow[]) => rollUp(shows).map((row) => row.map((one) => one.id));

describe("rollUp: which shows share a row", () => {
  it("rolls up shows next to each other with the same band and venue, and no setlist or recording", () => {
    expect(rows([show(1, 11), show(2, 12), show(3, 13)])).toEqual([[1, 2, 3]]);
  });

  it("stops a roll-up at a different venue", () => {
    expect(rows([show(1, 11), show(2, 12, { placeLine: BARN }), show(3, 13)])).toEqual([[1], [2], [3]]);
  });

  it("stops a roll-up at a different band", () => {
    expect(rows([show(1, 11), show(2, 12), show(3, 13, { band: ROADHOG })])).toEqual([[1, 2], [3]]);
  });

  it("stops a roll-up at a known setlist", () => {
    expect(rows([show(1, 11), show(2, 12, { listed: true }), show(3, 13)])).toEqual([[1], [2], [3]]);
  });

  it("stops a roll-up at a recording", () => {
    expect(rows([show(1, 11), show(2, 12), show(3, 13, { hasRecording: true }), show(4, 14)])).toEqual([[1, 2], [3], [4]]);
  });

  it("stops a roll-up at a show in between, though the shows after it match the ones before", () => {
    expect(rows([show(1, 11), show(2, 12, { placeLine: BARN }), show(3, 13), show(4, 14)])).toEqual([[1], [2], [3, 4]]);
  });

  it("keeps apart the shows a shared row would draw wrongly: the venue's doubt, the kind, a status, no place", () => {
    expect(rows([show(1, 11), show(2, 12, { placeCertainty: "POSSIBLE" })])).toEqual([[1], [2]]);
    expect(rows([show(1, 11), show(2, 12, { kind: "Interview" })])).toEqual([[1], [2]]);
    expect(rows([show(1, 11, { statusWords: "Canceled" }), show(2, 12, { statusWords: "Canceled" })])).toEqual([[1], [2]]);
    expect(rows([show(1, 11, { placeLine: [] }), show(2, 12, { placeLine: [] })])).toEqual([[1], [2]]);
  });

  it("stops a roll-up at a month's end, and keeps the shows with no known month to themselves", () => {
    // A run at the club from May 30 to June 2: two rows, one for each month.
    const june = (id: number, day: number) => show(id, day, { date: { ...show(id, day).date, dateMonth: 6 } });
    expect(rows([show(1, 30), show(2, 31), june(3, 1), june(4, 2)])).toEqual([
      [1, 2],
      [3, 4],
    ]);
    const yearOnly = (id: number) => show(id, 0, { date: { ...show(id, 0).date, dateMonth: null, dateDay: null } });
    expect(rows([yearOnly(1), yearOnly(2), show(3, 1), show(4, 2)])).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it("gives the IDs of each row of several shows, for the filter's style", () => {
    expect(rolledIds(rollUp([show(1, 11), show(2, 12), show(3, 13, { listed: true })]))).toEqual([[1, 2]]);
  });
});

describe("rollLayout: lines or columns", () => {
  it("gives two or three shows a line each, and four or more columns", () => {
    expect([1, 2, 3, 4, 6].map(rollLayout)).toEqual(["one", "lines", "lines", "columns", "columns"]);
  });
});

describe("the words of a rolled-up row", () => {
  it("counts the shows, and one show left says what a show's own row says", () => {
    expect(rolledNoSetlistWords(3)).toBe("3 shows, no setlist known");
    expect(rolledNoSetlistWords(1)).toBe("No setlist known");
  });

  it("leaves the shared year out of the last date", () => {
    expect(rollEndText("1976-04-02", "1976-04-17")).toBe("04-17");
    expect(rollEndText("1976-12-30", "1977-01-02")).toBe("1977-01-02");
  });
});

describe("rollUpStyle: a filter that hides some shows of a row", () => {
  const rolls = [[1, 2, 3, 4]];

  it("draws nothing while every show of the row shows", () => {
    expect(rollUpStyle(rolls, new Set([1, 2, 3, 4]))).toEqual([]);
  });

  it("hides the row when no show is left", () => {
    expect(rollUpStyle(rolls, new Set())).toEqual(['[data-roll="1"]{display:none!important}']);
  });

  it("picks the first and last date left, and their count", () => {
    const style = rollUpStyle(rolls, new Set([2, 3])).join("");
    expect(style).toContain('[data-roll="1"] [data-from]>:nth-child(2)');
    expect(style).toContain('[data-roll="1"] [data-to]>:nth-child(3)');
    expect(style).toContain('[data-roll="1"] [data-count]>:nth-child(2)');
    expect(style).not.toContain("data-upto");
  });

  it("drops the range's end when one show is left", () => {
    expect(rollUpStyle(rolls, new Set([4])).join("")).toContain('[data-roll="1"] [data-upto]{display:none!important}');
  });
});
