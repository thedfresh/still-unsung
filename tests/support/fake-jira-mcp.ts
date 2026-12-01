import type { IncomingMessage, ServerResponse } from "node:http";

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
