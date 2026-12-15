import { describe, expect, it } from "vitest";
import { instrumentNames, memberInstruments } from "./instruments";

describe("memberInstruments", () => {
  it("takes the member's own instruments first", () => {
    expect(memberInstruments(["guitar"], ["bass"], ["drums"])).toEqual(["guitar"]);
  });
  it("then those recorded on the show", () => {
    expect(memberInstruments([], ["bass"], ["drums"])).toEqual(["bass"]);
  });
  it("then the musician's defaults", () => {
    expect(memberInstruments([], [], ["drums"])).toEqual(["drums"]);
  });
  it("gives nothing when no list has a name", () => {
    expect(memberInstruments([], [])).toEqual([]);
  });
  it("reads names from instrument rows", () => {
    expect(instrumentNames([{ instrument: { displayName: "voice" } }])).toEqual(["voice"]);
  });
});
