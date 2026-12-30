import { describe, expect, it } from "vitest";
import { bandPlayedReader, inLineup, lineupReader, lineupState, type LineupEntryFact, type LineupPlace } from "./lineup";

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
});

describe("lineupReader", () => {
  // 1 is a member, 2 is a guest on one segment, 3 on the set and 4 on the show; 1 sat out segment 301.
  const entries = [
    entry({ personId: 1, bandId: BAND }),
    entry({ personId: 1, segmentId: 301, absent: true }),
    entry({ personId: 2, segmentId: 300 }),
    entry({ personId: 3, setId: 200 }),
    entry({ personId: 4, showId: 100 }),
    entry({ personId: 5, bandId: 99 }),
  ];
  const lineupAt = lineupReader(entries);

  it("gives everyone the lineup rule puts at each segment", () => {
    expect([...lineupAt(at())].sort()).toEqual([1, 2, 3, 4]);
    expect([...lineupAt(at({ segmentId: 301 }))].sort()).toEqual([3, 4]);
    expect([...lineupAt(at({ segmentId: 302 }))].sort()).toEqual([1, 3, 4]);
    expect([...lineupAt(at({ setId: 201, segmentId: 303 }))].sort()).toEqual([1, 4]);
    expect([...lineupAt(at({ bandId: 99, setId: 202, segmentId: 304 }))].sort()).toEqual([4, 5]);
  });

  it("answers as `inLineup` does, in any order of asking", () => {
    for (const segmentId of [302, 300, 301, null]) {
      for (const personId of [1, 2, 3, 4, 5]) expect(lineupAt(at({ segmentId })).has(personId)).toBe(inLineup(personId, entries, at({ segmentId })));
    }
  });
});

describe("bandPlayedReader", () => {
  const HUNTER = 1;
  const members = [entry({ personId: HUNTER, bandId: BAND, isHunter: true }), entry({ personId: 2, bandId: BAND }), entry({ personId: 3, bandId: BAND, dateYear: 1980 })];
  const played = (over: LineupEntryFact[], place = at()) => bandPlayedReader([...members, ...over])(place);
  const out = (personId: number, over: Partial<LineupEntryFact> = { segmentId: 300 }) => entry({ personId, absent: true, ...over });

  it("says no when every member but Hunter is marked out of the song, a guest or not", () => {
    expect(played([out(2), out(3)])).toBe(false);
    expect(played([out(2), out(3), entry({ personId: 9, showId: 100 })])).toBe(false);
    // Marked out at different levels, and only for this song.
    expect(played([out(2, { showId: 100 }), out(3)])).toBe(false);
    expect(played([out(2), out(3)], at({ segmentId: 301 }))).toBe(true);
  });

  it("says yes when one other member played, or when only Hunter sat out", () => {
    expect(played([])).toBe(true);
    expect(played([out(2)])).toBe(true);
    expect(played([out(HUNTER)])).toBe(true);
    // A member who missed the set but played this song.
    expect(played([out(2, { setId: 200 }), entry({ personId: 2, segmentId: 300 }), out(3)])).toBe(true);
  });

  it("ignores a member whose dates do not cover the show, and a band with no other member", () => {
    const left = entry({ personId: 4, bandId: BAND, dateYear: 1980, dateEndYear: 1982 });
    expect(played([left, out(2), out(3)])).toBe(false);
    expect(bandPlayedReader([members[0], out(9)])(at())).toBe(true);
    expect(played([out(2), out(3)], at({ bandId: null }))).toBe(true);
  });
});
