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
