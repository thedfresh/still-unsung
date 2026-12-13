import { readdirSync } from "node:fs";
import path from "node:path";

/** The .ts and .tsx files under a folder, tests left out, as paths with `/`. The tests that read the code (the source guards) share it; no page imports it. */
export function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name).split(path.sep).join("/"));
}
