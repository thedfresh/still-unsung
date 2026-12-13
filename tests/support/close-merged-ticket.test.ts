import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runJiraScript, startFakeJira, type ToolCall } from "./fake-jira-mcp";

const script = join(process.cwd(), "scripts", "close-merged-ticket.mjs");

let close: (() => void) | undefined;
afterEach(() => close?.());

// A fake Jira MCP server holding one ticket. A transition changes its status, unless `stuck`.
// It records which keys were read, so a test can see which ticket the script chose.
async function setup(ticket: { status: string; stuck?: boolean }) {
  let status = ticket.status;
  const asked: string[] = [];
  const fake = await startFakeJira((call) => {
    if (call.name === "transitionJiraIssue") {
      if (!ticket.stuck) status = String((call.args.targetStatus as { name: string }).name);
      return { data: { key: String(call.args.issueIdOrKey) } };
    }
    asked.push(String(call.args.issueIdOrKey));
    return { data: { key: String(call.args.issueIdOrKey), fields: { status: { name: status } } } };
  });
  close = fake.close;
  return { ...fake, asked };
}

const run = (url: string, env: Record<string, string> = {}) => runJiraScript(script, url, env);

const transitions = (calls: ToolCall[]) => calls.filter((c) => c.name === "transitionJiraIssue");

describe("close-merged-ticket", () => {
  it("moves the ticket named in the title to Done", async () => {
    const { url, calls } = await setup({ status: "In Progress" });
    const { code, out } = await run(url, { PR_TITLE: "HSA-7: Add the thing (#12)" });
    expect(code).toBe(0);
    expect(transitions(calls).map((c) => (c.args.targetStatus as { name: string }).name)).toEqual(["Done"]);
    expect(out).toContain("HSA-7 moved from In Progress to Done.");
  });

  it("changes nothing and passes when the title names no ticket", async () => {
    const { url, calls } = await setup({ status: "In Progress" });
    const { code, out } = await run(url, { PR_TITLE: "Bump a dependency (#13)" });
    expect(code).toBe(0);
    expect(calls).toEqual([]);
    expect(out).toContain("names no ticket");
  });

  it("changes nothing and passes when the ticket is already Done", async () => {
    const { url, calls } = await setup({ status: "Done" });
    const { code, out } = await run(url, { PR_TITLE: "HSA-7: Follow-up (#14)" });
    expect(code).toBe(0);
    expect(transitions(calls)).toEqual([]);
    expect(out).toContain("already Done");
  });

  it("moves only the first key in the title", async () => {
    const { url, calls, asked } = await setup({ status: "In Review" });
    const { code } = await run(url, { PR_TITLE: "HSA-21: Fix the list; also touches HSA-22 (#15)" });
    expect(code).toBe(0);
    expect(new Set(asked)).toEqual(new Set(["HSA-21"]));
    expect(transitions(calls).map((c) => c.args.issueIdOrKey)).toEqual(["HSA-21"]);
  });

  it("fails the run when the ticket does not reach Done", async () => {
    const { url } = await setup({ status: "In Progress", stuck: true });
    const { code, out } = await run(url, { PR_TITLE: "HSA-7: Add the thing (#12)" });
    expect(code).not.toBe(0);
    expect(out).toContain("did not move to Done");
  });

  it("checks but moves nothing in a dry run", async () => {
    const { url, calls } = await setup({ status: "In Progress" });
    const { code, out } = await run(url, { PR_TITLE: "HSA-7: Add the thing (#12)", DRY_RUN: "true" });
    expect(code).toBe(0);
    expect(transitions(calls)).toEqual([]);
    expect(out).toContain("Would move HSA-7 from In Progress to Done");
  });
});
