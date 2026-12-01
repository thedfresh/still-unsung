import { describe, expect, it } from "vitest";
import { lineupLines } from "./review-map";

// Invented people only.
const entry = (certainty: "CONFIRMED" | "PROBABLE" | "POSSIBLE" | "UNKNOWN") =>
  ({ id: 1, personId: 2, person: { name: "Test Guest" }, certainty, absent: false, sings: false, memberOverride: null, instruments: [{ instrument: { name: "fiddle" } }] }) as unknown as Parameters<typeof lineupLines>[0][number];

describe("lineupLines (item 129)", () => {
  it("marks a guest who is only reported, and says nothing for a confirmed one", () => {
    expect(lineupLines([entry("PROBABLE")], () => null)[0].text).toBe("Test Guest (probable): fiddle");
    expect(lineupLines([entry("CONFIRMED")], () => null)[0].text).toBe("Test Guest: fiddle");
  });
});
