import { nameFixesFrom } from "../../scripts/import-legacy/name-fixes";

// A small invented reviewed list for the legacy import test. The real list is private (it names
// old records); see scripts/import-legacy/name-fixes.ts.
export const TEST_NAME_FIXES = nameFixesFrom({
  SAME_PERSON: new Map([["dave freiberg", "David Freiberg"]]),
  BILL_ACTS: new Map([["jerry garcia band", { kind: "band", name: "Jerry Garcia Band" }]]),
});
