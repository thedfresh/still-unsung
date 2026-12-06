import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "./e2e";

// A small client of the app's MCP endpoint for the browser tests: the agent's path, as an agent uses it.

const HEADERS = { Accept: "application/json, text/event-stream", "Content-Type": "application/json" };

let nextId = 1;

/** One JSON-RPC call to the MCP endpoint, with an agent's token. */
export async function rpc(request: APIRequestContext, token: string, method: string, params: object) {
  return request.post("/api/v1/mcp", {
    headers: { ...HEADERS, Authorization: `Bearer ${token}` },
    data: { jsonrpc: "2.0", id: nextId++, method, params },
  });
}

/** Call one MCP tool and return its text, and whether the tool said it failed. */
export async function callTool(request: APIRequestContext, token: string, name: string, args: object) {
  const res = await rpc(request, token, "tools/call", { name, arguments: args });
  expect(res.status()).toBe(200);
  const body = await res.json();
  return { text: body.result.content[0].text as string, isError: Boolean(body.result.isError) };
}

/** Make an agent's token on the admin's tokens page. The page must be signed in as an admin. */
export async function makeAgentToken(page: Page, agentEmail: string, label: string): Promise<string> {
  await page.goto("/admin/tokens");
  await page.getByLabel("Agent user").selectOption({ label: agentEmail });
  await page.getByLabel("Label").fill(label);
  await page.getByRole("button", { name: "Make token" }).click();
  return (await page.getByTestId("new-token").textContent())!;
}
