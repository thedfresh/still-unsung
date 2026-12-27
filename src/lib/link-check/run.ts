import { FAILED_OUTCOMES, nextFailedRuns, type LinkOutcomeName, type Verdict } from "./outcome";

/** What one run did, for its one line of output. It names counts only, never an address. */
export interface RunCounts {
  asked: number;
  failed: number;
  skipped: number;
  dropped: number;
  /** Addresses not asked in this run because their site had trouble (robots.txt unreadable, or a 429 answer). */
  deferred: number;
}

/** What a stored row says before a run: only what the next row needs. */
export interface StoredCheck {
  failedRuns: number;
  firstFailedAt: Date | null;
  checkedAt: Date;
}

export interface CheckData {
  outcome: LinkOutcomeName;
  httpStatus: number | null;
  movedTo: string | null;
  failedRuns: number;
  firstFailedAt: Date | null;
  checkedAt: Date;
}

/** The row to store after one answer. The check changes no link: this row is all it writes. */
export function nextRow(previous: StoredCheck | undefined, verdict: Verdict, now: Date): CheckData {
  const failedRuns = nextFailedRuns(previous?.failedRuns ?? 0, verdict.outcome, previous ? now.getTime() - previous.checkedAt.getTime() : null);
  return {
    outcome: verdict.outcome,
    httpStatus: verdict.httpStatus,
    movedTo: verdict.movedTo,
    failedRuns,
    firstFailedAt: failedRuns > 0 ? (previous?.firstFailedAt ?? now) : null,
    checkedAt: now,
  };
}

/** Add one answer to the counts. */
export function count(counts: RunCounts, verdict: Verdict): void {
  counts.asked += 1;
  if (verdict.outcome === "SKIPPED") counts.skipped += 1;
  if (FAILED_OUTCOMES.includes(verdict.outcome)) counts.failed += 1;
}
