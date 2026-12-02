import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkPrBody } from "./pr-body.mjs";

describe("checkPrBody", () => {
  it("accepts the line in plain, bold or list form", () => {
    expect(checkPrBody("Summary\n\nShared modules used or created: none\n")).toBeNull();
    expect(checkPrBody("**Shared modules used or created:** `src/lib/order/` (created)\n")).toBeNull();
    expect(checkPrBody("- Shared modules used or created: src/lib/partial-date.ts\n")).toBeNull();
  });

  it("refuses a description without the line, or with the line left empty", () => {
    expect(checkPrBody("Summary\n\nRefs: HSA-1\n")).toMatch(/Shared modules used or created:/);
    expect(checkPrBody("Shared modules used or created:\nRefs: HSA-1\n")).not.toBeNull();
    expect(checkPrBody("**Shared modules used or created:** \n")).not.toBeNull();
    expect(checkPrBody("We list the shared modules used or created: below.\n")).not.toBeNull();
  });
});

describe("open-pr.mjs", () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  function run(body: string | null): Promise<{ code: number; stderr: string }> {
    dir = mkdtempSync(join(tmpdir(), "open-pr-"));
    if (body !== null) writeFileSync(join(dir, "pr-body.md"), body);
    const env = {
      ...process.env,
      GH_TOKEN: "x",
      GITHUB_REPOSITORY: "example/none",
      BRANCH: "hsa-1",
      TICKET: "HSA-1",
      AGENT_TMP: dir,
    };
    return new Promise((resolve) => {
      execFile("node", ["scripts/open-pr.mjs"], { env }, (error, _stdout, stderr) =>
        resolve({ code: error?.code ? Number(error.code) : 0, stderr }),
      );
    });
  }

  it("refuses to open a PR without the shared-modules line, before it calls GitHub", async () => {
    const { code, stderr } = await run("Summary\n\nRefs: HSA-1\n");
    expect(code).toBe(1);
    expect(stderr).toContain("Shared modules used or created:");
  });

  it("refuses to open a PR with no description file", async () => {
    const { code, stderr } = await run(null);
    expect(code).toBe(1);
    expect(stderr).toContain("pr-body.md is missing");
  });
});
