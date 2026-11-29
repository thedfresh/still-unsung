import { nameFixesFrom } from "../../scripts/import-legacy/name-fixes";

// A small invented reviewed list for the legacy import test. The real list is private (it names
// old records); see scripts/import-legacy/name-fixes.ts.
export const TEST_NAME_FIXES = nameFixesFrom({
  SAME_PERSON: new Map([["dave freiberg", "David Freiberg"]]),
  BILL_ACTS: new Map([["jerry garcia band", { kind: "band", name: "Jerry Garcia Band" }]]),
  // Review list 15 (item 129): the old flag on show 3 is about its date; segment 13's is "not on tape".
  SHOW_CERTAINTY: new Map([[3, { status: "CONFIRMED", date: "PROBABLE" }]]),
  SEGMENT_FIXES: new Map([[13, { playedCertainty: "PROBABLE", workCertainty: "CONFIRMED" }]]),
});
