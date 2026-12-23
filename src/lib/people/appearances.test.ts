import { describe, expect, it } from "vitest";
import { appearancesOf, showsByBand, type LineupFact, type ShowFact } from "./appearances";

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

describe("appearancesOf", () => {
  const shows = [show(10, 5, 1977, 1, 1), show(11, 5, 1979, 3, 1), show(12, 6, 1977, 2, 1)];
  const byBand = showsByBand(shows);
  const counted = new Set(shows.map((s) => s.id));

  it("makes an entry on a show a guest, or a member when the person is in the band", () => {
    const guest = appearancesOf([entry({ showId: 12, targetShowId: 12, instruments: ["flute"] })], byBand, counted);
    expect(guest).toMatchObject([{ showId: 12, role: "guest", bandId: null, instruments: ["flute"] }]);
    const member = appearancesOf([entry({ bandId: 5 }), entry({ id: 2, showId: 10, targetShowId: 10, instruments: ["organ"] })], byBand, counted);
    expect(member.find((a) => a.showId === 10)).toMatchObject({ role: "member", bandId: 5, instruments: ["organ"] });
  });

  it("keeps a guest with several entries at one show a guest, and a member a member", () => {
    const songs = [entry({ id: 2, targetShowId: 10, segmentId: 1, instruments: ["guitar"] }), entry({ id: 3, targetShowId: 10, segmentId: 2, sings: true })];
    expect(appearancesOf(songs, byBand, counted)).toMatchObject([{ showId: 10, role: "guest", bandId: null, instruments: ["guitar"], sings: true }]);
    const member = appearancesOf([entry({ bandId: 5 }), ...songs], byBand, counted);
    expect(member.find((a) => a.showId === 10)).toMatchObject({ role: "member", bandId: 5 });
  });

  it("lets the hand override decide", () => {
    const rows = appearancesOf([entry({ targetShowId: 12, memberOverride: "MEMBER" })], byBand, counted);
    expect(rows).toMatchObject([{ showId: 12, role: "member" }]);
    const guest = appearancesOf([entry({ bandId: 5 }), entry({ id: 2, showId: 10, targetShowId: 10, memberOverride: "GUEST" })], byBand, counted);
    expect(guest.find((a) => a.showId === 10)?.role).toBe("guest");
  });
});
