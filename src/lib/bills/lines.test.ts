import { describe, expect, it } from "vitest";
import { billLinesByBand, billLinesOf, type BillAct, type BillShow } from "./lines";

const hunter = (role: BillAct["role"]): BillAct => ({ role, bandId: 1, personId: null, isHunter: true });
const band = (bandId: number, role: BillAct["role"]): BillAct => ({ role, bandId, personId: null, isHunter: false });

describe("bill lines", () => {
  const shows: BillShow[] = [
    { showId: 10, acts: [hunter("OPENER"), band(7, "HEADLINER")] },
    { showId: 11, acts: [hunter("HEADLINER"), band(7, "OPENER")] },
    { showId: 12, acts: [hunter("CO_BILL"), band(7, "CO_BILL")] },
    { showId: 13, acts: [band(7, "HEADLINER")] },
    { showId: 14, acts: [hunter("OPENER"), band(8, "HEADLINER")] },
  ];

  it("counts a shared bill, and the shows where Hunter opened for the act", () => {
    const lines = billLinesOf(shows, { bandId: 7 });
    expect(lines).toMatchObject({ shared: 3, openedFor: 1, sharedShowIds: [10, 11, 12], openedForShowIds: [10] });
  });

  it("gives no line to a show without Hunter's act, or to Hunter's own act", () => {
    expect(billLinesOf(shows, { bandId: 1 }).shared).toBe(0);
    expect(billLinesOf(shows, { personId: 99 }).shared).toBe(0);
  });

  it("lists every band that shared a bill", () => {
    const all = billLinesByBand(shows);
    expect([...all.keys()].sort()).toEqual([7, 8]);
    expect(all.get(8)?.openedFor).toBe(1);
  });
});
