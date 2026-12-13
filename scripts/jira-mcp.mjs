// A small client for the Atlassian MCP server, signed in as the Jira user Claude (HSA-166).
//
// The Claude Jira token is an MCP token: Jira's REST API rejects it (401) or treats the call as
// anonymous (a search answers with no issues). So the workflow's scripts call Jira tools through
// the same MCP server that Claude's own tools use. Used by scripts/claim-ticket.mjs, scripts/close-merged-ticket.mjs and
// scripts/next-ready-ticket.mjs.
//
// Needs: JIRA_EMAIL, JIRA_TOKEN. Optional: MCP_URL.

const clean = (value) => value.trim().replace(/^["']|["']$/g, "").replace(/[\r\n ]/g, "");

/**
 * Opens a session and returns `tool(name, args)`, which calls one Jira tool and returns its answer
 * as an object. Any failure throws an Error with a short message (never the credentials).
 */
export async function connectJira({ email, token, url = "https://mcp.atlassian.com/v2/mcp" }) {
  const auth = `Basic ${Buffer.from(`${clean(email)}:${clean(token)}`).toString("base64")}`;
  let session = null;
  let nextId = 1;

  async function rpc(method, params, notification = false) {
    const message = { jsonrpc: "2.0", method, params, ...(notification ? {} : { id: nextId++ }) };
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: auth,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(session ? { "Mcp-Session-Id": session } : {}),
      },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error(`Jira MCP ${method} failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
    session = response.headers.get("mcp-session-id") ?? session;
    if (notification) return null;
    const text = await response.text();
    const answer = (response.headers.get("content-type") ?? "").includes("text/event-stream")
      ? text
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => JSON.parse(line.slice(5)))
          .find((m) => m.id === message.id)
      : JSON.parse(text);
    if (!answer) throw new Error(`Jira MCP ${method} gave no answer.`);
    if (answer.error) throw new Error(`Jira MCP ${method} failed: ${JSON.stringify(answer.error).slice(0, 300)}`);
    return answer.result;
  }

  await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "still-unsung-workflow", version: "1" },
  });
  await rpc("notifications/initialized", {}, true);

  return async function tool(name, args) {
    const result = await rpc("tools/call", { name, arguments: args });
    const text = (result.content ?? []).map((part) => part.text ?? "").join("");
    if (result.isError) throw new Error(`${name} failed: ${text.slice(0, 500)}`);
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${name} did not answer in JSON: ${text.slice(0, 300)}`);
    }
  };
}

/** The answer's payload: tools wrap it in `data`, older answers in `issues.nodes`. */
export const payload = (answer) => answer?.data ?? answer?.issues?.nodes?.[0] ?? answer;

/** Prints a GitHub error annotation and stops the run with a failure. */
export function stopRun(message) {
  console.log(`::error::${message}`);
  process.exit(1);
}
