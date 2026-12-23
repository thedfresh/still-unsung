import { describe, expect, it } from "vitest";
import { actsOnBills, billLinesOf, editedShowBill, showBillOf, type BillAct, type BillShow } from "./lines";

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

  it("lists every band and person that shared a bill, never Hunter's own act or a show without him", () => {
    const solo: BillAct = { role: "OPENER", bandId: null, personId: 5, isHunter: false };
    const more: BillShow[] = [...shows, { showId: 15, acts: [hunter("HEADLINER"), solo] }, { showId: 16, acts: [band(9, "HEADLINER")] }];
    expect(actsOnBills(more)).toEqual([
      { act: { bandId: 7 }, shared: 3 },
      { act: { bandId: 8 }, shared: 1 },
      { act: { personId: 5 }, shared: 1 },
    ]);
  });
});

describe("the bill line of one show", () => {
  const act = (role: BillAct["role"], name: string | null, isHunter = false) => ({ role, name, isHunter });

  it("splits the acts Hunter opened for from the others, in bill order", () => {
    expect(showBillOf([act("OPENER", "Hunter's band", true), act("HEADLINER", "Big Band"), act("CO_BILL", "Third Band")])).toEqual({
      openedFor: ["Big Band"],
      with: ["Third Band"],
    });
  });

  it("puts every other act under 'with' when Hunter did not open, also with no entry for Hunter", () => {
    expect(showBillOf([act("HEADLINER", "Hunter's band", true), act("OPENER", "Small Band")])).toEqual({ openedFor: [], with: ["Small Band"] });
    expect(showBillOf([act("HEADLINER", "Big Band")])).toEqual({ openedFor: [], with: ["Big Band"] });
  });

  it("adds the certainty note after a name that is not confirmed", () => {
    const possible = { ...act("HEADLINER", "Big Band"), certainty: "POSSIBLE" };
    const probable = { ...act("CO_BILL", "Mid Band"), certainty: "PROBABLE" };
    const sure = { ...act("CO_BILL", "Third Band"), certainty: "CONFIRMED" };
    expect(showBillOf([act("OPENER", "Hunter's band", true), possible, probable, sure])).toEqual({ openedFor: ["Big Band (possible)"], with: ["Mid Band", "Third Band"] });
  });

  it("leaves out the show's own band, as a guest appearance's card is that band's", () => {
    const own = { ...act("HEADLINER", "Host Band"), bandId: 5 };
    const other = { ...act("CO_BILL", "Other Band"), bandId: 6 };
    expect(showBillOf([own, other], 5)).toEqual({ openedFor: [], with: ["Other Band"] });
    expect(showBillOf([own], 5)).toBeNull();
    expect(showBillOf([own, other])).toEqual({ openedFor: [], with: ["Host Band", "Other Band"] });
  });

  it("reads the show editor's bill: the show's own band, or Hunter as a person, is Hunter's act", () => {
    const entry = (role: string, actName: string, actBandId: number | null, actPersonId: number | null = null) => ({ role, actName, actBandId, actPersonId, certainty: "CONFIRMED" });
    const own = { bandId: 5, hunterId: 99 };
    expect(editedShowBill([entry("OPENER", "Invented Band", 5), entry("HEADLINER", "Big Band", 6)], own)).toEqual({ openedFor: ["Big Band"], with: [] });
    expect(editedShowBill([entry("OPENER", "Robert Hunter", null, 99), entry("HEADLINER", "Big Band", 6)], own)).toEqual({ openedFor: ["Big Band"], with: [] });
    expect(editedShowBill([entry("HEADLINER", "Invented Band", 5)], own)).toBeNull();
  });

  it("gives no line for a bill of Hunter's acts and private acts only", () => {
    expect(showBillOf([act("HEADLINER", "Hunter's band", true), act("OPENER", null)])).toBeNull();
    expect(showBillOf([])).toBeNull();
  });
});
