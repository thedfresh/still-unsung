import { describe, expect, it } from "vitest";
import { checkNameFixes, creditFullName, markFixUsed, nameFixesFrom, trackFixUse, unmatchedFixes } from "./name-fixes.ts";
import { SUMMARY_LIMIT, stageTalkSegments } from "./stage-talk.ts";

// Invented entries only: the real reviewed list is private.
const fixes = nameFixesFrom({
  CREDIT_FULL_NAMES: new Map([[1, new Map([["smith", "Alice Smith"]])], [2, new Map([["jones", "Bob Jones"]])]]),
  BILL_ACTS: new Map([["test band", { kind: "band", name: "Test Band" }]]),
  BILL_OVERRIDES: new Map([[5, [{ act: "test band", role: "HEADLINER" }, { act: "show", role: "OPENER" }]]]),
});

describe("the reviewed list", () => {

  it("finds a credit fix only on its own song", () => {
    expect(creditFullName(fixes, "songs:1:musicBy", "smith")).toBe("Alice Smith");
    expect(creditFullName(fixes, "songs:2:musicBy", "smith")).toBeUndefined();
    expect(creditFullName(fixes, "musicians:1", "smith")).toBeUndefined();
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

describe("fixes that matched nothing (HSA-205)", () => {
  it("counts a lookup that finds an entry, or a use marked by hand, and lists the rest", () => {
    const raw = nameFixesFrom({
      BILLED_AS: new Map([[1, "Test Billing"], [2, "Unused Billing"]]),
      SET_NOTES: new Map([[3, "A set note"]]),
      REVIEWED_ROWS: new Map([["01-bill", new Map([["events:4", "why"], ["events:5", "why"]])]]),
    });
    const { fixes, used } = trackFixUse(raw);
    expect(fixes.billedAs.get(1)).toBe("Test Billing");
    expect(fixes.billedAs.get(99)).toBeUndefined();
    markFixUsed(used, "REVIEWED_ROWS", "01-bill events:4");
    expect(unmatchedFixes(raw, used)).toEqual(["BILLED_AS 2", "SET_NOTES 3", "REVIEWED_ROWS 01-bill events:5"]);
  });
});

describe("stage-talk fixes (review list 03)", () => {

  it("keeps the old text as the words as heard, or as the summary", () => {
    expect(stageTalkSegments(7, "Some words.", undefined)).toEqual([{ legacyId: "show_banter:7", index: 0, summary: null, words: "Some words.", piece: null }]);
    expect(stageTalkSegments(7, "Some words.", {})[0].words).toBe("Some words.");
    expect(stageTalkSegments(7, "He tells a story.", { summary: true })[0]).toMatchObject({ summary: "He tells a story.", words: null });
    expect(() => stageTalkSegments(7, "x".repeat(SUMMARY_LIMIT + 1), { summary: true })).toThrow(/STAGE_TALK 7: the summary is over 300/);
  });

  it("splits a row into pieces found in order, and stops on a passage that is missing", () => {
    const text = "[Shout: Again!] Again? All right.";
    const parts = stageTalkSegments(8, text, { pieces: [{ words: "Again!", speaker: "audience" }, { words: "Encore!", given: true, speaker: "audience" }, { words: "Again? All right." }] });
    expect(parts.map((p) => [p.legacyId, p.index, p.words])).toEqual([
      ["show_banter:8:1", 0, "Again!"],
      ["show_banter:8:2", 1, "Encore!"],
      ["show_banter:8:3", 2, "Again? All right."],
    ]);
    expect(stageTalkSegments(8, text, { pieces: [{ words: "All right." }] })[0].legacyId).toBe("show_banter:8");
    // "Again!" appears only before "All right.", so in this order it is not found.
    expect(() => stageTalkSegments(8, text, { pieces: [{ words: "All right." }, { words: "Again!" }] })).toThrow(/STAGE_TALK 8 piece 2/);
    expect(() => stageTalkSegments(8, text, { pieces: [{ words: "Missing" }] })).toThrow(/^STAGE_TALK 8 piece 1: [^M]*$/);
    // A summary piece is a passage too, found in the same order.
    expect(stageTalkSegments(8, text, { pieces: [{ summary: "[Shout: Again!]" }, { words: "All right." }] }).map((p) => [p.summary, p.words])).toEqual([["[Shout: Again!]", null], [null, "All right."]]);
    expect(() => stageTalkSegments(8, text, { pieces: [{ summary: "All right." }, { summary: "Again?" }] })).toThrow(/STAGE_TALK 8 piece 2/);
  });
});
