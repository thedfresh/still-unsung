import { describe, expect, it } from "vitest";
import { actKey, readBill } from "./step-bills.ts";

// Invented acts and wording in the shapes the old billing field and notes use.
describe("readBill (data-model item 124)", () => {
  it("reads 'Opened for X' from the billing field: X headlines, the show's act opens", () => {
    expect(readBill("Opened for the Test Band", null)).toEqual([
      { act: "test band", role: "HEADLINER" },
      { act: "show", role: "OPENER" },
    ]);
    expect(readBill("Test Trio opened for Alice Smith", null)?.[0]).toEqual({ act: "alice smith", role: "HEADLINER" });
    expect(readBill('Opened for The Test Band at the "Test Reunion"', null)?.[0].act).toBe("test band");
  });

  it("reads the notes when the billing field is empty", () => {
    expect(readBill(null, "Contributor: A. Taper. Comments: Opened for the Test Band. *With Test Band.")?.[0].act).toBe("test band");
  });

  it("makes a set break for 'Performed between X sets'", () => {
    expect(readBill("Performed between The Test Band sets", null)).toEqual([
      { act: "test band", role: "HEADLINER" },
      { act: "show", role: "SET_BREAK" },
    ]);
  });

  it("lets 'between X and Y's sets' in the notes win over 'Opened for' in the billing field", () => {
    expect(readBill("Opened for The Test Band", "Notes: (performed between Alice Smith and The Test Band's sets)")).toEqual([
      { act: "alice smith", role: "HEADLINER" },
      { act: "show", role: "SET_BREAK" },
      { act: "test band", role: "HEADLINER" },
    ]);
  });

  it("reads 'X opened' from the notes: the show's act headlines, X opens", () => {
    expect(readBill(null, "Contributor: A. Taper. Recordings: Audience. Comments: Bob Jones opened. *With Bob Jones.")).toEqual([
      { act: "show", role: "HEADLINER" },
      { act: "bob jones", role: "OPENER" },
    ]);
    expect(readBill(null, "Alice Smith and Bob Jones opened. Tape cut.")?.map((r) => r.act)).toEqual(["show", "alice smith", "bob jones"]);
    expect(readBill(null, "The show opened with a test song.")).toBeNull();
  });

  it("reads no bill from a billed name or a festival name", () => {
    expect(readBill('Alice Smith & Bob Jones "The Duo"', null)).toBeNull();
    expect(readBill("Test Festival", null)).toBeNull();
  });
});

describe("actKey", () => {
  it("drops a leading 'the' and a trailing period", () => {
    expect(actKey("The Test Band.")).toBe("test band");
  });
});
