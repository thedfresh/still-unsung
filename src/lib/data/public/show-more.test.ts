import { describe, expect, it } from "vitest";
import { buildLineup } from "./show-more";
import type { LineupRow } from "./show-more-queries";
import type { PublicDateParts } from "./show-types";

// Invented rows: one member of band 1, with no instrument of their own.
const names = (...list: string[]) => list.map((displayName) => ({ instrument: { displayName } }));
const date = { dateYear: 1977, dateMonth: 3, dateDay: 1, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" } as unknown as PublicDateParts;

function member(over: Partial<LineupRow> = {}): LineupRow {
  return {
    id: 1,
    bandId: 1,
    showId: null,
    setId: null,
    segmentId: null,
    personId: 7,
    dateYear: null,
    dateMonth: null,
    dateDay: null,
    dateEndYear: null,
    dateEndMonth: null,
    dateEndDay: null,
    certainty: "CONFIRMED",
    absent: false,
    memberOverride: null,
    person: { name: "Test Person", slug: "test-person", entity: { isPublic: true }, key: "test-person", defaultInstruments: names("fiddle") },
    instruments: [],
    ...over,
  } as unknown as LineupRow;
}

describe("a member's instruments on the show page", () => {
  const band = { bandId: 1, isHunterBand: false };

  it("fall back to the musician's defaults when nothing else names one", () => {
    expect(buildLineup([member()], date, band).show[0].instruments).toEqual(["fiddle"]);
  });

  it("prefer those recorded on the show to the defaults", () => {
    const rows = [member(), member({ id: 2, bandId: null, showId: 5, instruments: names("banjo") })];
    expect(buildLineup(rows, date, band).show[0].instruments).toEqual(["banjo"]);
  });

  it("apply the same order to a set with its own band", () => {
    const rows = [member({ bandId: 2 })];
    const lineup = buildLineup(rows, date, band, new Map([[9, { bandId: 2, isHunterBand: false }]]));
    expect(lineup.bySet.get(9)?.[0].instruments).toEqual(["fiddle"]);
  });
});
