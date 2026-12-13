export type CheckStatus = "ok" | "error";

/** The release the server runs: its tag (release-YYYY-MM-DD[.n]) and the commit it was built from. */
export interface LiveRelease {
  tag: string;
  commit: string;
}

export interface HealthReport {
  status: CheckStatus;
  version: string;
  checks: { database: CheckStatus };
  /** Only present on a server that deploys by release tag. */
  release?: LiveRelease;
  /**
   * Only present where backups run (prod): the UTC time of the newest checked backup upload.
   * Information only: it never changes `status`, which release.sh reads (HSA-509).
   */
  backup?: { last: string };
}

const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/**
 * Read the stamp file backup-prod.sh writes after each checked upload.
 * Returns null for a missing file or anything that is not one UTC time, so nothing else leaks.
 */
export function parseBackupStamp(text: string | null): string | null {
  const value = text?.trim() ?? "";
  return STAMP.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
}

/**
 * Read the ".release" file a deploy writes into the release folder (scripts/deploy/release.sh).
 * Returns null for a missing or malformed file, so a local run reports no release.
 */
export function parseLiveRelease(text: string | null): LiveRelease | null {
  if (text === null) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return null;
    const { tag, commit } = data as Record<string, unknown>;
    if (typeof tag !== "string" || typeof commit !== "string") return null;
    return { tag, commit };
  } catch {
    return null;
  }
}

/**
 * Turn the result of the individual checks into the health report and HTTP status
 * the deploy's health check reads. Any failing check makes the whole report fail.
 */
export function buildHealthReport(
  databaseOk: boolean,
  version: string,
  release: LiveRelease | null = null,
  lastBackup: string | null = null,
): {
  report: HealthReport;
  httpStatus: 200 | 503;
} {
  const database: CheckStatus = databaseOk ? "ok" : "error";
  const status: CheckStatus = database === "ok" ? "ok" : "error";
  const report: HealthReport = { status, version, checks: { database } };
  if (release) report.release = release;
  if (lastBackup) report.backup = { last: lastBackup };
  return { report, httpStatus: status === "ok" ? 200 : 503 };
}
