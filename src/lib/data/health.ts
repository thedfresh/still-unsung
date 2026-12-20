import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPrisma } from "@/lib/db";
import { buildHealthReport, parseBackupStamp, parseLiveRelease, type HealthReport } from "@/lib/health";
import packageJson from "@/package.json";

/**
 * The health report of this server and its HTTP status: a real database round trip, the live
 * release and the newest backup. `/api/health` and the plain public server's health path answer it.
 */
export async function checkHealth(): Promise<{ report: HealthReport; httpStatus: 200 | 503 }> {
  // pingDatabase reports a failure as false, without leaking error details.
  const [databaseOk, release, stamp] = await Promise.all([pingDatabase(), readLiveReleaseFile(), readBackupStampFile()]);
  return buildHealthReport(databaseOk, packageJson.version, parseLiveRelease(release), parseBackupStamp(stamp));
}

/** True when the database answers a trivial query. Never throws and never exposes error details. */
export async function pingDatabase(): Promise<boolean> {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/** The text of the ".release" file in the folder the server runs from, or null when there is none. */
export async function readLiveReleaseFile(): Promise<string | null> {
  try {
    return await readFile(join(process.cwd(), ".release"), "utf8");
  } catch {
    return null;
  }
}

/**
 * The text of the backup stamp file named by the setting BACKUP_STAMP_FILE (prod only), or null
 * when the setting is unset or the file is missing (HSA-509).
 */
export async function readBackupStampFile(env: Record<string, string | undefined> = process.env): Promise<string | null> {
  const path = env.BACKUP_STAMP_FILE?.trim();
  if (!path) return null;
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}
