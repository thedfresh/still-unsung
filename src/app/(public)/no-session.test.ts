import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** The folders of the public pages and the frame around them: the routes, and the shared UI with the footer. */
const FOLDERS = ["src/app/(public)", "src/components/ui"];

/** The modules that read the signed-in user or the session. */
const SESSION_READERS = /from\s+["'](?:@\/lib\/current-user|@\/auth|next-auth(?:\/[^"']*)?)["']/;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

describe("public pages", () => {
  it("never read the session: no public page, frame or footer imports a session reader", () => {
    const readers = FOLDERS.flatMap(sourceFiles).filter((file) => SESSION_READERS.test(readFileSync(file, "utf8")));
    expect(readers).toEqual([]);
  });
});
