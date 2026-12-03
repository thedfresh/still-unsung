import { describe, expect, it } from "vitest";
import { appearancesOf, covers, showsByBand, type LineupFact, type ShowFact } from "./appearances";

const NONE = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null };

function entry(over: Partial<LineupFact>): LineupFact {
  return {
    id: 1,
    personId: 1,
    bandId: null,
    showId: null,
    targetShowId: null,
    setId: null,
    segmentId: null,
    isHunter: false,
    absent: false,
    memberOverride: null,
    sings: false,
    certainty: "CONFIRMED",
    instruments: [],
    ...NONE,
    ...over,
  };
}

const show = (id: number, bandId: number | null, year: number | null, month: number | null = null, day: number | null = null): ShowFact => ({
  id,
  bandId,
  dateYear: year,
  dateMonth: month,
  dateDay: day,
  isHunterBand: false,
});

describe("covers", () => {
  it("covers a partial show date by overlap, and an open end runs on", () => {
    const member = { ...NONE, dateYear: 1976, dateEndYear: 1978, dateEndMonth: 6 };
    expect(covers(member, { dateYear: 1977, dateMonth: null, dateDay: null })).toBe(true);
    expect(covers(member, { dateYear: 1978, dateMonth: 6, dateDay: 30 })).toBe(true);
    expect(covers(member, { dateYear: 1978, dateMonth: 7, dateDay: 1 })).toBe(false);
    expect(covers({ ...NONE, dateYear: 1980 }, { dateYear: 1999, dateMonth: 1, dateDay: 1 })).toBe(true);
    expect(covers({ ...NONE, dateYear: 1980 }, { dateYear: 1979, dateMonth: 12, dateDay: 31 })).toBe(false);
  });

  it("matches every member when the show has no known year", () => {
    expect(covers({ ...NONE, dateYear: 1980 }, { dateYear: null, dateMonth: null, dateDay: null })).toBe(true);
  });
});

describe("appearancesOf", () => {
  const shows = [show(10, 5, 1977, 1, 1), show(11, 5, 1979, 3, 1), show(12, 6, 1977, 2, 1)];
  const byBand = showsByBand(shows);
  const counted = new Set(shows.map((s) => s.id));

  it("makes a band member of the band's shows inside the member's dates", () => {
    const rows = appearancesOf([entry({ bandId: 5, dateYear: 1977, dateEndYear: 1978, instruments: ["bass"], sings: true })], byBand, counted);
    expect(rows).toEqual([{ showId: 10, role: "member", bandId: 5, instruments: ["bass"], sings: true, certainty: "CONFIRMED" }]);
  });

  it("makes Hunter a member of every show of his own band, outside his member dates", () => {
    const own = [{ ...show(10, 5, 1988, 3, 20), isHunterBand: true }, { ...show(11, 6, 1988, 3, 21), isHunterBand: false }];
    const dated = { bandId: 5, dateYear: 1975, dateEndYear: 1976 };
    const hunter = appearancesOf([entry({ ...dated, isHunter: true })], showsByBand(own), new Set([10, 11]));
    expect(hunter).toMatchObject([{ showId: 10, role: "member", bandId: 5 }]);
    // Another member keeps the dates rule, and Hunter keeps it at a band that is not his.
    expect(appearancesOf([entry(dated)], showsByBand(own), new Set([10, 11]))).toEqual([]);
    expect(appearancesOf([entry({ ...dated, bandId: 6, isHunter: true })], showsByBand(own), new Set([10, 11]))).toEqual([]);
  });

  it("makes an entry on a show a guest, or a member when the person is in the band", () => {
    const guest = appearancesOf([entry({ showId: 12, targetShowId: 12, instruments: ["flute"] })], byBand, counted);
    expect(guest).toMatchObject([{ showId: 12, role: "guest", bandId: null, instruments: ["flute"] }]);
    const member = appearancesOf([entry({ bandId: 5 }), entry({ id: 2, showId: 10, targetShowId: 10, instruments: ["organ"] })], byBand, counted);
    expect(member.find((a) => a.showId === 10)).toMatchObject({ role: "member", bandId: 5, instruments: ["organ"] });
  });

  it("lets the hand override decide", () => {
    const rows = appearancesOf([entry({ targetShowId: 12, memberOverride: "MEMBER" })], byBand, counted);
    expect(rows).toMatchObject([{ showId: 12, role: "member" }]);
    const guest = appearancesOf([entry({ bandId: 5 }), entry({ id: 2, showId: 10, targetShowId: 10, memberOverride: "GUEST" })], byBand, counted);
    expect(guest.find((a) => a.showId === 10)?.role).toBe("guest");
  });

  it("drops a show the person was absent from, and ignores an absent set entry", () => {
    const absentShow = appearancesOf([entry({ bandId: 5 }), entry({ id: 2, showId: 10, targetShowId: 10, absent: true })], byBand, counted);
    expect(absentShow.map((a) => a.showId)).toEqual([11]);
    const absentSet = appearancesOf([entry({ bandId: 5 }), entry({ id: 2, showId: null, targetShowId: 10, absent: true })], byBand, counted);
    expect(absentSet.map((a) => a.showId).sort()).toEqual([10, 11]);
  });

  it("leaves out a show that is not counted", () => {
    expect(appearancesOf([entry({ showId: 99, targetShowId: 99 })], byBand, counted)).toEqual([]);
  });
});
