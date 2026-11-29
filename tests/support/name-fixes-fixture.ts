import { nameFixesFrom } from "../../scripts/import-legacy/name-fixes";

// A small invented reviewed list for the legacy import test. The real list is private (it names
// old records); see scripts/import-legacy/name-fixes.ts.
export const TEST_NAME_FIXES = nameFixesFrom({
  SAME_PERSON: new Map([["dave freiberg", "David Freiberg"]]),
  BILL_ACTS: new Map([["jerry garcia band", { kind: "band", name: "Jerry Garcia Band" }]]),
  // Review list 15 (item 129): the old flag on show 3 is about its date; segment 13's is "not on tape".
  SHOW_CERTAINTY: new Map([[3, { status: "CONFIRMED", date: "PROBABLE" }]]),
  SEGMENT_FIXES: new Map([[13, { playedCertainty: "PROBABLE", workCertainty: "CONFIRMED" }]]),
  // Review list 03: row 4 splits into a tease and three turns, row 5 is a summary, row 6 has
  // another speaker, a missing start, a note and an allusion.
  STAGE_TALK: new Map([
    [4, { pieces: [{ song: 5 }, { words: "Play the test!", speaker: "audience" }, { words: "Peggy!", given: true, speaker: "audience" }, { words: "Sure, here is the test song." }] }],
    [5, { summary: true }],
    [6, { pieces: [{ words: "A test remark.", speaker: { musician: 2, certainty: "POSSIBLE" }, cutAtStart: true, publicNote: "see the test page", alludesTo: 1 }] }],
  ]),
});
