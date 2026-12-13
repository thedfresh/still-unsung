import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runJiraScript, startFakeJira, type ToolCall } from "./fake-jira-mcp";

const script = join(process.cwd(), "scripts", "claim-ticket.mjs");
const AGENT = "agent-account";

let close: (() => void) | undefined;
afterEach(() => close?.());

// A fake Jira MCP server holding one ticket. A transition changes its status.
async function setup(ticket: { status: string; assignee: string | null }) {
  let status = ticket.status;
  const fake = await startFakeJira((call) => {
    if (call.name === "atlassianUserInfo") return { data: { accountId: AGENT } };
    if (call.name === "transitionJiraIssue") {
      status = String((call.args.targetStatus as { name: string }).name);
      return { data: { key: "HSA-7" } };
    }
    const assignee = ticket.assignee ? { accountId: ticket.assignee, displayName: ticket.assignee } : null;
    return { data: { key: "HSA-7", fields: { status: { name: status }, assignee } } };
  });
  close = fake.close;
  return fake;
}

const run = (url: string, env: Record<string, string> = {}) => runJiraScript(script, url, { TICKET: "HSA-7", ...env });

const transitions = (calls: ToolCall[]) => calls.filter((c) => c.name === "transitionJiraIssue");

describe("claim-ticket", () => {

  it("stops the run, changing nothing, when the ticket is not Ready", async () => {
    const { url, calls } = await setup({ status: "In Progress", assignee: AGENT });
    const { code, out } = await run(url);
    expect(code).toBe(1);
    expect(out).toContain("HSA-7 is In Progress, not Ready");
    expect(transitions(calls)).toEqual([]);
  });
});
