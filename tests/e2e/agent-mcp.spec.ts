import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

const HEADERS = { Accept: "application/json, text/event-stream", "Content-Type": "application/json" };

let nextId = 1;
async function rpc(request: APIRequestContext, token: string, method: string, params: object) {
  return request.post("/api/v1/mcp", {
    headers: { ...HEADERS, Authorization: `Bearer ${token}` },
    data: { jsonrpc: "2.0", id: nextId++, method, params },
  });
}

async function callTool(request: APIRequestContext, token: string, name: string, args: object) {
  const res = await rpc(request, token, "tools/call", { name, arguments: args });
  expect(res.status()).toBe(200);
  const body = await res.json();
  return { text: body.result.content[0].text as string, isError: Boolean(body.result.isError) };
}

/** Make the private import rules page when the test database has none. Plain SQL, synthetic text. */
async function ensureImportRulesPage(): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM guide_pages WHERE slug = 'agent-import-rules'`);
  if (found.length > 0) return found[0].id;
  const rows = await query<{ id: number }>(`INSERT INTO entities (kind, "isPublic") VALUES ('GUIDE_PAGE', false) RETURNING id`);
  await query(
    `INSERT INTO guide_pages (id, title, body, slug, "updatedAt") VALUES ($1, 'Agent import rules', 'Placeholder.', 'agent-import-rules', now())`,
    [rows[0].id],
  );
  return rows[0].id;
}

test.describe("the MCP endpoint", () => {
  test("tells a new client to read the import rules, serves them, and shows an edit at once", async ({ context, baseURL, page, request }, testInfo) => {
    // All projects edit the same page, so only the desktop project runs this test.
    test.skip(testInfo.project.name !== "desktop", "The projects share one rules page.");
    const admin = await seedSignedInUser("ADMIN");
    const agent = await seedSignedInUser("AGENT");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    await page.goto("/admin/tokens");
    await page.getByLabel("Agent user").selectOption({ label: agent.email });
    await page.getByLabel("Label").fill("rules e2e");
    await page.getByRole("button", { name: "Make token" }).click();
    const token = (await page.getByTestId("new-token").textContent())!;
    const pageId = await ensureImportRulesPage();

    const init = await rpc(request, token, "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "e2e", version: "1" },
    });
    expect((await init.json()).result.instructions).toContain("get_import_rules");

    const tools = await (await rpc(request, token, "tools/list", {})).json();
    const names = (tools.result.tools as Array<{ name: string }>).map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["preview_undo", "find_work", "find_source", "list_changes"]));
    expect(names).not.toContain("undo");

    const first = await callTool(request, token, "get_import_rules", {});
    expect(first.isError).toBe(false);
    expect(first.text).toMatch(/^Import rules \(rev \d+\):/);
    const rev = Number(/rev (\d+)/.exec(first.text)![1]);

    const words = `Rules text ${Date.now()}`;
    const preview = await callTool(request, token, "preview_changes", {
      evidence: { ownKnowledge: true },
      edits: [{ op: "update", type: "GuidePage", id: pageId, rev, fields: { body: words } }],
    });
    expect(preview.isError).toBe(false);
    const applied = await callTool(request, token, "apply_changes", { token: /Apply token: (suprev_\S+)/.exec(preview.text)![1] });
    expect(applied.isError).toBe(false);
    const listed = await callTool(request, token, "list_changes", {});
    expect(listed.isError).toBe(false);
    expect(listed.text).toMatch(/^Change \d+ \(applied, /);
    const second = await callTool(request, token, "get_import_rules", {});
    expect(second.text).toContain(words);
    expect(second.text).toContain(`rev ${rev + 1}`);

    // An agent cannot make the page public, rename it or delete it.
    const refusedEdits = [
      { op: "update", type: "GuidePage", id: pageId, rev: rev + 1, fields: { isPublic: true } },
      { op: "update", type: "GuidePage", id: pageId, rev: rev + 1, fields: { slug: "other" } },
      { op: "delete", type: "GuidePage", id: pageId, rev: rev + 1 },
    ];
    for (const edit of refusedEdits) {
      const refused = await callTool(request, token, "preview_changes", { evidence: { ownKnowledge: true }, edits: [edit] });
      expect(refused.text).toContain("The import rules page stays private");
      expect(refused.text).not.toContain("Apply token");
    }

    // The rules are on no public page, and the home page does not carry them.
    const home = await request.get("/");
    expect(await home.text()).not.toContain(words);
    const missing = await request.get("/agent-import-rules");
    expect(missing.status()).toBe(404);
    expect(await missing.text()).not.toContain(words);
  });
});

