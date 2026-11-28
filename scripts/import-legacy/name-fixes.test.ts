import { describe, expect, it } from "vitest";
import { checkNameFixes, creditFullName, nameFixesFrom, noNameFixes } from "./name-fixes.ts";

// Invented entries only: the real reviewed list is private.
const fixes = nameFixesFrom({
  CREDIT_FULL_NAMES: new Map([[1, new Map([["smith", "Alice Smith"]])], [2, new Map([["jones", "Bob Jones"]])]]),
  BILL_ACTS: new Map([["test band", { kind: "band", name: "Test Band" }]]),
  BILL_OVERRIDES: new Map([[5, [{ act: "test band", role: "HEADLINER" }, { act: "show", role: "OPENER" }]]]),
});

describe("the reviewed list", () => {
  it("reads each export into its field, and a missing export as an empty list", () => {
    expect(fixes.creditFullNames.size).toBe(2);
    expect(fixes.whitegumPages.size).toBe(0);
    expect(noNameFixes().billActs.size).toBe(0);
  });

  it("reports an export it does not read, and refuses one that is not a Map", () => {
    const ignored: string[] = [];
    nameFixesFrom({ WHITEGUM_LINKS: new Map() }, (names) => ignored.push(...names));
    expect(ignored).toEqual(["WHITEGUM_LINKS"]);
    expect(() => nameFixesFrom({ BILLED_AS: [[1, "x"]] })).toThrow(/not a Map/);
  });

  it("finds a credit fix only on its own song", () => {
    expect(creditFullName(fixes, "songs:1:musicBy", "smith")).toBe("Alice Smith");
    expect(creditFullName(fixes, "songs:2:musicBy", "smith")).toBeUndefined();
    expect(creditFullName(fixes, "musicians:1", "smith")).toBeUndefined();
  });

  it("finds no mistakes in a sound list", () => {
    expect(checkNameFixes(fixes)).toEqual([]);
  });

  it("reports the mistakes that would make the import skip or misread a fix", () => {
    const bad = nameFixesFrom({
      CREDIT_FULL_NAMES: new Map([[1, new Map([["Smith", "Smith"]])]]),
      SAME_PERSON: new Map([["Dave  Jones", "David Jones"]]),
      MUSICIAN_FULL_NAMES: new Map([[3, { name: "Al Smith", firstName: "Alan", lastName: "Smith" }]]),
      BILL_ACTS: new Map([["The Band.", { kind: "band", name: "The Band" }]]),
      FESTIVAL_EDITIONS: new Map([["Test Fest 1980", { kind: "festival", events: [1], bill: ["nobody"] }]]),
    });
    const problems = checkNameFixes(bad);
    expect(problems).toHaveLength(6);
    expect(problems.join("\n")).toMatch(/"nobody" is on a bill/);
  });
});
