import { readFile } from "node:fs/promises";

/** Read a private JSON file named by an import setting. A file that is not readable JSON stops the run. */
export async function readJsonFile(setting: string, file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (err) {
    throw new Error(`${setting} (${file}) is not readable JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
}
