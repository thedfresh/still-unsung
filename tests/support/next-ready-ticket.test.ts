import { execFile } from "node:child_process";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { answerMcp, type ToolCall } from "./fake-jira-mcp";

const script = join(process.cwd(), "scripts", "next-ready-ticket.mjs");

type Issue = { key: string; fields: { labels: string[] } };
const issue = (key: string, labels: string[] = []): Issue => ({ key, fields: { labels } });

let server: Server | undefined;
afterEach(() => server?.close());

// A fake GitHub and Jira MCP server in one. Jira answers in the order given (it sorts, oldest first).
async function setup(options: { issues: Issue[]; runs?: object[] }) {
  const dispatches: unknown[] = [];
  const calls: ToolCall[] = [];
  server = createServer(async (req: IncomingMessage, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (await answerMcp(req, res, body, () => ({ data: { issues: options.issues } }), calls)) return;
    res.setHeader("Content-Type", "application/json");
    if (req.url?.includes("/actions/workflows/claude-agent.yml/runs")) {
      res.end(JSON.stringify({ workflow_runs: options.runs ?? [] }));
    } else if (req.url?.endsWith("/dispatches")) {
      dispatches.push(JSON.parse(body));
      res.statusCode = 204;
      res.end();
    } else {
      res.statusCode = 404;
      res.end("{}");
    }
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, dispatches, calls };
}

function run(url: string, env: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      "node",
      [script],
      {
        env: {
          ...process.env,
          JIRA_EMAIL: "agent@example.test",
          JIRA_TOKEN: "synthetic-token",
          GH_TOKEN: "synthetic-github-token",
          GITHUB_REPOSITORY: "owner/repo",
          GITHUB_API_URL: url,
          MCP_URL: `${url}/mcp`,
          GITHUB_RUN_ID: "100",
          TICKET: "HSA-1",
          TRIED: "",
          ...env,
        },
      },
      (error, stdout, stderr) => (error ? reject(new Error(stderr || String(error))) : resolve(stdout)),
    );
  });
}

describe("next-ready-ticket", () => {
  it("asks Jira, as the agent, for its Ready tickets oldest first, and starts a run for the first", async () => {
    const { url, dispatches, calls } = await setup({ issues: [issue("HSA-10", ["Fable"]), issue("HSA-11"), issue("HSA-12")] });
    await run(url);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe("searchJiraIssuesUsingJql");
    expect(calls[0].args.jql).toBe(
      "project = HSA AND status = Ready AND assignee = currentUser() ORDER BY statusCategoryChangedDate ASC, key ASC",
    );
    expect(dispatches).toEqual([{ ref: "main", inputs: { ticket: "HSA-10", model: "fable", tried: "HSA-1" } }]);
  });

  it("skips the ticket of this run and the tickets of earlier runs in the chain", async () => {
    const { url, dispatches } = await setup({ issues: [issue("HSA-1"), issue("HSA-2"), issue("HSA-3", ["opus"])] });
    await run(url, { TICKET: "HSA-1", TRIED: "HSA-2" });
    expect(dispatches).toEqual([{ ref: "main", inputs: { ticket: "HSA-3", model: "opus", tried: "HSA-2,HSA-1" } }]);
  });

  it("starts nothing when the queue is empty", async () => {
    const { url, dispatches } = await setup({ issues: [issue("HSA-1")] });
    const out = await run(url);
    expect(dispatches).toEqual([]);
    expect(out).toContain("queue is empty");
  });

  it("starts nothing when another ticket run is waiting or running", async () => {
    const { url, dispatches } = await setup({
      issues: [issue("HSA-2")],
      runs: [
        { id: 100, event: "workflow_dispatch", status: "in_progress" },
        { id: 101, event: "repository_dispatch", status: "pending" },
      ],
    });
    const out = await run(url);
    expect(dispatches).toEqual([]);
    expect(out).toContain("continues the queue");
  });

  it("ignores finished runs and comment runs", async () => {
    const { url, dispatches } = await setup({
      issues: [issue("HSA-2")],
      runs: [
        { id: 90, event: "workflow_dispatch", status: "completed" },
        { id: 91, event: "issue_comment", status: "in_progress" },
      ],
    });
    await run(url);
    expect(dispatches).toHaveLength(1);
  });

  it("prints the dispatch and sends nothing in a dry run", async () => {
    const { url, dispatches } = await setup({ issues: [issue("HSA-2")] });
    const out = await run(url, { DRY_RUN: "true" });
    expect(dispatches).toEqual([]);
    expect(out).toContain('"ticket":"HSA-2"');
  });

  it("fails when Jira refuses the login, instead of reporting an empty queue", async () => {
    const { url, dispatches } = await setup({ issues: [issue("HSA-2")] });
    await expect(run(url, { JIRA_TOKEN: "wrong-token" })).rejects.toThrow(/searching Jira failed: .*401/);
    expect(dispatches).toEqual([]);
  });
});
