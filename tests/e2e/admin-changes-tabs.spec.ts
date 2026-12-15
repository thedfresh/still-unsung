import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { callTool, makeAgentToken } from "../support/mcp-client";
import { addShow, freeDate } from "../support/show-builder";

// HSA-438: the Changes job. One smoke test (HSA-472): the log opens a change, Undo asks in the modal,
// and the page shows the undo. The test reads the page, not the database. The tabs, the badge, the
// drafts and previews, and the rule check are in component and database tests (`tab-nav.test.tsx`,
// `undo-modal.test.tsx`, `rule-check.test.tsx`, `admin-counts.test.ts`, `pending-preview.test.ts`,
// `save-rules.test.ts`, `undo.test.ts`). Invented data only.

test("opens a change from the log, and Undo asks in the modal, then undoes it", async ({ page, request, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const agent = await seedSignedInUser("AGENT");
  const token = await makeAgentToken(page, agent.email, "changes log e2e");
  const showId = await addShow({ slug: `show-log-${randomBytes(4).toString("hex")}`, ...(await freeDate()) });
  const rev = (await query<{ rev: number }>(`SELECT rev FROM shows WHERE id = $1`, [showId]))[0].rev;
  const name = `Invented Log Fest ${randomBytes(3).toString("hex")}`;
  const preview = await callTool(request, token, "preview_changes", {
    evidence: { ownKnowledge: true },
    edits: [{ op: "update", type: "Show", id: showId, rev, fields: { eventName: name } }],
  });
  expect(preview.isError, preview.text).toBe(false);
  const applied = await callTool(request, token, "apply_changes", { token: /Apply token: (suprev_\S+)/.exec(preview.text)![1] });
  expect(applied.isError, applied.text).toBe(false);
  const [{ id }] = await query<{ id: number }>(`SELECT "changesetId" AS id FROM changeset_items WHERE "tableName" = 'shows' AND "recordId" = $1 ORDER BY "changesetId" DESC LIMIT 1`, [showId]);

  // A link to one change finds its page; the list marks the open line.
  await page.goto(`/admin/changes?change=${id}`);
  // The log is an index grid under the open change's card (HSA-541): the open change's row is marked.
  const list = page.getByRole("table", { name: "Log of changes" });
  await expect(list.locator("[role=row][data-current]")).toHaveCount(1);
  await expect(page.getByRole("main")).toContainText("Evidence: own knowledge");

  await page.getByRole("button", { name: `Undo change ${id}` }).click();
  await page.getByRole("button", { name: `Confirm undo of change ${id}` }).click();
  // The log opens the undo, a change of its own, and says which change it undid.
  await expect(page).toHaveURL(new RegExp(`/admin/changes\\?change=(?!${id}$)\\d+$`));
  await expect(page.getByRole("main")).toContainText(`This change undid change ${id}.`);
  // The first change now reads as undone, in the log under the card.
  await expect(list.locator(`#row-${id}`)).toContainText("Undone: ");
});
