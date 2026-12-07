import { describe, expect, it } from "vitest";
import { checkNameFixes, creditFullName, markFixUsed, membershipDates, nameFixesFrom, trackFixUse, unmatchedFixes } from "./name-fixes.ts";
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

describe("fixes to shows, labels, addresses, bands and sets (HSA-297)", () => {
  it("checks the HSA-330 exports: authors, references, roles, instruments, empty text", () => {
    const bad = nameFixesFrom({
      OUTSIDE_WORKS: new Map([["a", { title: "A", kind: "poem", author: "X", authors: ["Y"] }], ["b", { title: "B", kind: "poem", authors: ["X", "Y"] }]]),
      SEGMENT_REFERENCES: new Map([[1, [{ kind: "quotes", song: 1, suite: "S" }, { kind: "alludes to", work: "missing" }]]]),
      SEGMENT_VOCALS: new Map([[1, [{ musician: 1, role: "SOLO" }]]]),
      SEGMENT_LINEUP: new Map([[1, [{ musician: 1, instruments: [] }]]]),
      WORK_NOTES: new Map([[1, { body: " ", isPublic: true }]]),
      DROPPED_SONGS: new Map([[1, ""]]),
    });
    const problems = checkNameFixes(bad).join("\n");
    expect(problems).toMatch(/OUTSIDE_WORKS a: needs one of/);
    expect(problems).not.toMatch(/OUTSIDE_WORKS b/);
    expect(problems).toMatch(/reference 1: needs one of song, work or suite/);
    expect(problems).toMatch(/reference 2: "missing" is not in OUTSIDE_WORKS/);
    expect(problems).toMatch(/role is "SOLO"/);
    expect(problems).toMatch(/musician 1 has no instruments/);
    expect(problems).toMatch(/WORK_NOTES 1: the note is empty/);
    expect(problems).toMatch(/DROPPED_SONGS 1: the reason is empty/);
  });

  it("reads the new exports, and an absent export is empty", () => {
    const read = nameFixesFrom({
      SHOW_FIXES: new Map([[1, { status: "SPURIOUS", dateYear: 1980, publicNote: "A note." }]]),
      SHOW_LABELS: new Map([[2, "Early"]]),
      OLD_ADDRESSES: new Map([["/shows/old", 2]]),
      BAND_NAMES: new Map([[3, { displayName: "Short Name" }]]),
      SET_FIXES: new Map([[4, { dropNote: "both", setType: "Reading" }]]),
    });
    expect(checkNameFixes(read)).toEqual([]);
    expect(read.showFixes.get(1)?.status).toBe("SPURIOUS");
    expect(nameFixesFrom({}).setFixes.size).toBe(0);
  });

  it("reports a blank or empty venue fix (HSA-412)", () => {
    const bad = nameFixesFrom({
      VENUE_FIXES: new Map([
        [1, { name: " " }],
        [2, { city: "" }],
        [3, { name: "Test Hall", parents: [] }],
        [4, { parents: [{ kind: "campus", name: "Test College", otherNames: [" "] }] }],
        [5, { name: "Test Hall", city: "Fixville", parents: [{ kind: "campus", name: "Test College", otherNames: ["TC"] }] }],
      ]),
    });
    const problems = checkNameFixes(bad).join("\n");
    expect(problems).toMatch(/VENUE_FIXES 1: the name is blank/);
    expect(problems).toMatch(/VENUE_FIXES 2: the town is blank/);
    expect(problems).toMatch(/VENUE_FIXES 3: parents is empty/);
    expect(problems).toMatch(/VENUE_FIXES 4: "Test College" has a blank other name/);
    expect(problems).not.toMatch(/VENUE_FIXES 5/);
  });

  it("reports a bad status, an empty label and a path with no slash", () => {
    const bad = nameFixesFrom({
      SHOW_FIXES: new Map([[1, { status: "GONE" }], [2, { dateMonth: 5 }], [3, { dateYear: 1980, dateMonth: 13 }], [4, { publicNote: " " }]]),
      SHOW_LABELS: new Map([[5, " "]]),
      OLD_ADDRESSES: new Map([["shows/old", 5]]),
      BAND_NAMES: new Map([[6, { displayName: "" }]]),
      SET_FIXES: new Map([[7, { dropNote: "some" }]]),
    });
    const problems = checkNameFixes(bad).join("\n");
    expect(problems).toMatch(/SHOW_FIXES 1: "GONE"/);
    expect(problems).not.toMatch(/SHOW_FIXES 2/); // a month alone keeps the old year
    expect(problems).toMatch(/SHOW_FIXES 3: month 13/);
    expect(problems).toMatch(/SHOW_FIXES 4: the public note is empty/);
    expect(problems).toMatch(/SHOW_LABELS 5/);
    expect(problems).toMatch(/OLD_ADDRESSES: "shows\/old"/);
    expect(problems).toMatch(/BAND_NAMES 6/);
    expect(problems).toMatch(/SET_FIXES 7/);
  });
});

describe("reviewed actions (HSA-329)", () => {
  it("reads a list in order, keyed by place, and checks each action", () => {
    const read = nameFixesFrom({ REVIEWED_ACTIONS: [{ kind: "merge-show", loser: 1, survivor: 2 }, { kind: "move-segment", performance: 3, after: 4 }] });
    expect([...read.reviewedActions.keys()]).toEqual([1, 2]);
    expect(checkNameFixes(read)).toEqual([]);
    expect(() => nameFixesFrom({ REVIEWED_ACTIONS: new Map() })).toThrow(/not an array/);
    const bad = nameFixesFrom({ REVIEWED_ACTIONS: [{ kind: "merge-show", loser: 5, survivor: 5 }, { kind: "move-segment", performance: 3, before: 1, after: 2, privateNote: " " }, { kind: "swap" }] });
    const problems = checkNameFixes(bad).join("\n");
    expect(problems).toMatch(/REVIEWED_ACTIONS 1: the loser and the survivor are the same show/);
    expect(problems).toMatch(/REVIEWED_ACTIONS 2: use before or after, not both/);
    expect(problems).toMatch(/REVIEWED_ACTIONS 2: the private note is empty/);
    expect(problems).toMatch(/REVIEWED_ACTIONS 3: kind is "swap"/);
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

describe("membership dates kept to the month (HSA-341)", () => {
  const raw = nameFixesFrom({ MEMBERSHIP_MONTHS: new Map([[7, "Placeholder days."], [99, "A band the data does not have."]]) });

  it("drops the day for a listed band, and keeps it for any other band", () => {
    const row = { band_id: 7, joined_date: "1980-03-01", left_date: "1982-11-30" };
    expect(membershipDates(raw, row)).toEqual({ joined: { year: 1980, month: 3, day: null }, left: { year: 1982, month: 11, day: null } });
    expect(membershipDates(raw, { ...row, band_id: 8 })).toEqual({ joined: { year: 1980, month: 3, day: 1 }, left: { year: 1982, month: 11, day: 30 } });
    expect(membershipDates(raw, { band_id: 7, joined_date: null, left_date: null }).left).toEqual({ year: null, month: null, day: null });
  });

  it("is empty when absent, reports an entry that matches no band, and an empty reason", () => {
    expect(nameFixesFrom({}).membershipMonths.size).toBe(0);
    const { fixes, used } = trackFixUse(raw);
    membershipDates(fixes, { band_id: 7, joined_date: "1980-03-01" });
    expect(unmatchedFixes(raw, used)).toEqual(["MEMBERSHIP_MONTHS 99"]);
    expect(checkNameFixes(nameFixesFrom({ MEMBERSHIP_MONTHS: new Map([[7, " "]]) }))).toEqual(["MEMBERSHIP_MONTHS 7: the reason is empty"]);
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
