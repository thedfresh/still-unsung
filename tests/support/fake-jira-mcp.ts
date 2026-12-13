import { execFile } from "node:child_process";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** One Jira tool call the fake MCP server received. */
export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

/**
 * Answers the Atlassian MCP server's part of a request, for the workflow scripts' tests
 * (scripts/jira-mcp.mjs). `answer` gives each tool's result; the call is recorded in `calls`.
 * Returns false when the request is not for the MCP path, so the caller can answer it.
 */
export async function answerMcp(
  req: IncomingMessage,
  res: ServerResponse,
  body: string,
  answer: (call: ToolCall) => unknown,
  calls: ToolCall[],
): Promise<boolean> {
  if (req.url !== "/mcp") return false;
  if (req.headers.authorization !== `Basic ${Buffer.from("agent@example.test:synthetic-token").toString("base64")}`) {
    res.statusCode = 401;
    res.end('{"error":"invalid_token"}');
    return true;
  }
  const message = JSON.parse(body) as { id?: number; method: string; params: { name: string; arguments: Record<string, unknown> } };
  res.setHeader("Mcp-Session-Id", "session-1");
  if (message.id === undefined) {
    res.statusCode = 202;
    res.end();
    return true;
  }
  let result: unknown = { protocolVersion: "2025-06-18", capabilities: {}, serverInfo: { name: "fake", version: "1" } };
  if (message.method === "tools/call") {
    const call = { name: message.params.name, args: message.params.arguments };
    calls.push(call);
    result = { content: [{ type: "text", text: JSON.stringify(answer(call)) }], isError: false };
  }
  // The real server answers with an event stream.
  res.setHeader("Content-Type", "text/event-stream");
  res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: message.id, result })}\n\n`);
  return true;
}

/**
 * Starts a fake Jira MCP server on a free port. `answer` gives each tool's result. Returns its
 * MCP address, the calls it received, and `close`.
 */
export async function startFakeJira(answer: (call: ToolCall) => unknown) {
  const calls: ToolCall[] = [];
  const server: Server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (!(await answerMcp(req, res, body, answer, calls))) {
      res.statusCode = 404;
      res.end("{}");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  return { url, calls, close: () => server.close() };
}

/** Runs a workflow script with the fake server's credentials. Resolves with its exit code and output. */
export function runJiraScript(script: string, url: string, env: Record<string, string> = {}) {
  return new Promise<{ code: number; out: string }>((resolve) => {
    execFile(
      "node",
      [script],
      { env: { ...process.env, JIRA_EMAIL: "agent@example.test", JIRA_TOKEN: "synthetic-token", MCP_URL: url, ...env } },
      (error, stdout, stderr) => resolve({ code: error ? Number(error.code ?? 1) : 0, out: stdout + stderr }),
    );
  });
}
