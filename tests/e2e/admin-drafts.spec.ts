import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { openGroup } from "../support/record-editor-e2e";

// HSA-310: an editor's draft is kept on the server, one per person per record, so a draft started on
// one device opens on another. One smoke test (HSA-472): it needs two browsers. The keep and the
// failed keep are in `use-kept-draft.test.tsx`. The editor's message after a failed keep, the lock
// during the review and Back to editing are in `editor-form.test.tsx`. The review step is in
// `tests/db/review-step.test.ts`. Invented data only.

test("a draft started in one browser opens in another, for the same user", async ({ page, context, browser, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [entity.id, "Draft Test Person", `draft-${randomBytes(4).toString("hex")}`]);
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);

  await page.goto(`/admin/people/${entity.id}`);
  // The other names are in the "Names" card (HSA-536); an unsaved row is "the new other name" (HSA-538).
  await openGroup(page, "Names");
  await page.getByRole("button", { name: "Add an other name" }).click();
  await page.getByRole("textbox", { name: "Spelling of the new other name" }).fill("Tex");
  await expect.poll(async () => (await query(`SELECT 1 FROM drafts WHERE "userId" = $1 AND "recordKey" = $2`, [admin.id, String(entity.id)])).length).toBe(1);

  // The second device: another browser with its own session of the same user.
  const token = randomBytes(24).toString("hex");
  await query(`INSERT INTO sessions ("sessionToken", "userId", expires, "updatedAt") VALUES ($1, $2, now() + interval '1 hour', now())`, [token, admin.id]);
  const other = await browser.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `10.9.${randomBytes(1)[0]}.${randomBytes(1)[0]}` } });
  await other.addCookies([{ name: "authjs.session-token", value: token, url: baseURL! }]);
  const second = await other.newPage();
  await second.goto(`/admin/people/${entity.id}`);
  await expect(second.getByText("A draft from an earlier visit is open.")).toBeVisible();
  // The cards are open (HSA-527): the draft's edit shows at once, and the save bar counts it.
  await openGroup(second, "Names");
  await expect(second.getByRole("textbox", { name: "Spelling of the new other name" })).toHaveValue("Tex");
  await expect(second.getByRole("region", { name: "Unsaved changes" }).getByText(/^1\s*unsaved\s*change$/)).toBeVisible();
  await other.close();
});
