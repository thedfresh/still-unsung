import { describe, expect, it } from "vitest";
import { inLineup, lineupState, memberCovers, type LineupEntryFact, type LineupPlace } from "./lineup";

const NONE = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null };
const BAND = 10;

const entry = (over: Partial<LineupEntryFact>): LineupEntryFact => ({
  personId: 1,
  bandId: null,
  showId: null,
  setId: null,
  segmentId: null,
  absent: false,
  isHunter: false,
  ...NONE,
  ...over,
});

const at = (over: Partial<LineupPlace> = {}): LineupPlace => ({
  bandId: BAND,
  isHunterBand: false,
  showId: 100,
  setId: 200,
  segmentId: 300,
  date: { dateYear: 1988, dateMonth: 3, dateDay: 20 },
  ...over,
});

describe("memberCovers", () => {
  it("follows the member dates for anyone else", () => {
    expect(memberCovers({ ...NONE, dateYear: 1985, dateEndYear: 1986, isHunter: false }, at({ isHunterBand: true }))).toBe(false);
    expect(memberCovers({ ...NONE, dateYear: 1985, dateEndYear: 1990, isHunter: false }, at())).toBe(true);
  });

  it("puts Hunter in every show of his own band, whatever the member dates say", () => {
    const dated = { ...NONE, dateYear: 1975, dateEndYear: 1976, isHunter: true };
    expect(memberCovers(dated, at({ isHunterBand: true }))).toBe(true);
    // At a band that is not his, his member dates apply.
    expect(memberCovers(dated, at({ isHunterBand: false }))).toBe(false);
  });
});

describe("lineupState", () => {
  it("is in for a member on the date and out for one off the dates", () => {
    expect(lineupState(1, [entry({ bandId: BAND, dateYear: 1980 })], at())).toBe("in");
    expect(lineupState(1, [entry({ bandId: BAND, dateYear: 1980, dateEndYear: 1982 })], at())).toBe("out");
    expect(lineupState(1, [entry({ bandId: 99, dateYear: 1980 })], at())).toBe("out");
  });

  it("keeps Hunter in his own band's show and takes him out only by an absent entry", () => {
    const member = entry({ bandId: BAND, dateYear: 1975, dateEndYear: 1976, isHunter: true });
    expect(inLineup(1, [member], at({ isHunterBand: true }))).toBe(true);
    const absent = entry({ showId: 100, absent: true, isHunter: true });
    expect(lineupState(1, [member, absent], at({ isHunterBand: true }))).toBe("absent");
  });

  it("lets the most specific entry win: segment, set, show, then the band", () => {
    const member = entry({ bandId: BAND, dateYear: 1980 });
    expect(lineupState(1, [member, entry({ showId: 100, absent: true })], at())).toBe("absent");
    expect(lineupState(1, [member, entry({ showId: 100, absent: true }), entry({ setId: 200 })], at())).toBe("in");
    expect(lineupState(1, [entry({ setId: 200, absent: true }), entry({ segmentId: 300 })], at())).toBe("in");
    // An entry for another set or segment does not apply.
    expect(lineupState(1, [member, entry({ setId: 201, absent: true })], at())).toBe("in");
  });

  it("is in for a guest named on the show, and ignores other people's entries", () => {
    expect(lineupState(1, [entry({ showId: 100 })], at())).toBe("in");
    expect(lineupState(2, [entry({ showId: 100 })], at())).toBe("out");
  });
});
