import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPrisma } from "@/lib/db";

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
