import { execFile } from "node:child_process";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { answerMcp, type ToolCall } from "./fake-jira-mcp";

const script = join(process.cwd(), "scripts", "claim-ticket.mjs");
const AGENT = "agent-account";

let server: Server | undefined;
afterEach(() => server?.close());

// A fake Jira MCP server holding one ticket. A transition changes its status.
async function setup(ticket: { status: string; assignee: string | null }) {
  const calls: ToolCall[] = [];
  let status = ticket.status;
  server = createServer(async (req: IncomingMessage, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const answered = await answerMcp(
      req,
      res,
      body,
      (call) => {
        if (call.name === "atlassianUserInfo") return { data: { accountId: AGENT } };
        if (call.name === "transitionJiraIssue") {
          status = String(call.args.transitionName);
          return { data: { key: "HSA-7" } };
        }
        const assignee = ticket.assignee ? { accountId: ticket.assignee, displayName: ticket.assignee } : null;
        return { data: { key: "HSA-7", fields: { status: { name: status }, assignee } } };
      },
      calls,
    );
    if (!answered) {
      res.statusCode = 404;
      res.end("{}");
    }
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, calls };
}

function run(url: string, env: Record<string, string> = {}) {
  return new Promise<{ code: number; out: string }>((resolve) => {
    execFile(
      "node",
      [script],
      { env: { ...process.env, JIRA_EMAIL: "agent@example.test", JIRA_TOKEN: "synthetic-token", MCP_URL: url, TICKET: "HSA-7", ...env } },
      (error, stdout, stderr) => resolve({ code: error ? Number(error.code ?? 1) : 0, out: stdout + stderr }),
    );
  });
}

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
