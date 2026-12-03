import { describe, expect, it } from "vitest";
import type { LineupEntryFact, LineupPlace } from "./lineup";
import { isSungDelivery, singersOf, type SingersInput } from "./singers";

const NONE = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null };
const HUNTER = 1;
const MELTON = 2;
const GUS = 3;
const BAND = 10;

const entry = (over: Partial<LineupEntryFact>): LineupEntryFact => ({
  personId: MELTON,
  bandId: null,
  showId: null,
  setId: null,
  segmentId: null,
  absent: false,
  isHunter: false,
  ...NONE,
  ...over,
});

const at: LineupPlace = { bandId: BAND, isHunterBand: true, showId: 100, setId: 200, segmentId: 300, date: { dateYear: 1985, dateMonth: 6, dateDay: 1 } };

const input = (over: Partial<SingersInput>): SingersInput => ({
  vocals: [],
  defaultSingers: [MELTON],
  isSung: true,
  hunterId: HUNTER,
  lineup: [entry({ bandId: BAND, dateYear: 1984, dateEndYear: 1986 })],
  at,
  ...over,
});

describe("singersOf", () => {
  it("lets the vocal entries win over the default singer", () => {
    const vocals = [{ personId: GUS, role: "LEAD" as const }];
    expect(singersOf(input({ vocals }))).toEqual({ source: "vocal", people: vocals });
  });

  it("ignores a harmony or backing entry alone, and keeps only the lead entries", () => {
    const harmony = [{ personId: GUS, role: "HARMONY" as const }, { personId: GUS, role: "BACKING" as const }];
    expect(singersOf(input({ vocals: harmony })).source).toBe("default");
    const lead = { personId: MELTON, role: "LEAD" as const };
    expect(singersOf(input({ vocals: [...harmony, lead] }))).toEqual({ source: "vocal", people: [lead] });
  });

  it("keeps an unknown singer: an entry with no person still wins", () => {
    const vocals = [{ personId: null, role: "LEAD" as const }];
    expect(singersOf(input({ vocals })).source).toBe("vocal");
  });

  it("names the default singer when that person is in the lineup", () => {
    expect(singersOf(input({}))).toEqual({ source: "default", people: [{ personId: MELTON, role: "LEAD" }] });
  });

  it("names a guest default singer from an entry on the show", () => {
    const lineup = [entry({ showId: 100 })];
    expect(singersOf(input({ lineup })).source).toBe("default");
  });

  it("falls back to Hunter when the default singer is not in the lineup", () => {
    const lineup = [entry({ bandId: BAND, dateYear: 1970, dateEndYear: 1972 })];
    expect(singersOf(input({ lineup }))).toEqual({ source: "hunter", people: [{ personId: HUNTER, role: "LEAD" }] });
  });

  it("falls back to Hunter when the default singer is absent from the segment", () => {
    const lineup = [entry({ bandId: BAND, dateYear: 1984 }), entry({ segmentId: 300, absent: true })];
    expect(singersOf(input({ lineup })).source).toBe("hunter");
  });

  it("falls back to Hunter when the work has no default singer", () => {
    expect(singersOf(input({ defaultSingers: [] })).source).toBe("hunter");
  });

  it("names no one when Hunter was absent", () => {
    const lineup = [entry({ personId: HUNTER, isHunter: true, showId: 100, absent: true })];
    expect(singersOf(input({ defaultSingers: [], lineup }))).toEqual({ source: "none", people: [] });
  });

  it("derives no singer for a song that is not sung", () => {
    expect(singersOf(input({ isSung: false }))).toEqual({ source: "none", people: [] });
  });
});

describe("isSungDelivery", () => {
  it("reads no delivery as sung", () => {
    expect([null, "SUNG", "SUNG_A_CAPPELLA"].map(isSungDelivery)).toEqual([true, true, true]);
    expect(["PLAYED", "SPOKEN", "RECORDING_PLAYED"].map(isSungDelivery)).toEqual([false, false, false]);
  });
});
