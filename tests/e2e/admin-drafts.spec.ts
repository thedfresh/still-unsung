import { randomBytes } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

// HSA-310, architecture 3.8: an editor's draft is kept on the server, one per person per record,
// so a draft started on one device opens on another. Invented data only.

test("a draft started in one browser opens in another, for the same user", async ({ page, context, browser, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [entity.id, "Draft Test Person", `draft-${randomBytes(4).toString("hex")}`]);
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);

  await page.goto(`/admin/people/${entity.id}`);
  await page.getByRole("button", { name: "Add an other name" }).click();
  await page.getByRole("textbox", { name: "Other name 1" }).fill("Tex");
  await expect.poll(async () => (await query(`SELECT 1 FROM drafts WHERE "userId" = $1 AND "recordKey" = $2`, [admin.id, String(entity.id)])).length).toBe(1);

  // The second device: another browser with its own session of the same user.
  const token = randomBytes(24).toString("hex");
  await query(`INSERT INTO sessions ("sessionToken", "userId", expires, "updatedAt") VALUES ($1, $2, now() + interval '1 hour', now())`, [token, admin.id]);
  const other = await browser.newContext({ baseURL, extraHTTPHeaders: { "x-forwarded-for": `10.9.${randomBytes(1)[0]}.${randomBytes(1)[0]}` } });
  await other.addCookies([{ name: "authjs.session-token", value: token, url: baseURL! }]);
  const second = await other.newPage();
  await second.goto(`/admin/people/${entity.id}`);
  await expect(second.getByText("A draft from an earlier visit is open.")).toBeVisible();
  await expect(second.getByRole("textbox", { name: "Other name 1" })).toHaveValue("Tex");
  await other.close();
});

/** A person with a signed-in admin, for the editor tests. */
async function personEditor(context: BrowserContext, baseURL: string) {
  const admin = await seedSignedInUser("ADMIN");
  const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  const suffix = randomBytes(4).toString("hex");
  await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [entity.id, "Lock Test Person", `lock-${suffix}`, `lock-test-person-${suffix}`]);
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL }]);
  const kept = async () => (await query(`SELECT 1 FROM drafts WHERE "userId" = $1 AND "recordKey" = $2`, [admin.id, String(entity.id)])).length;
  return { id: entity.id, kept };
}

test("a draft that the server could not keep says so, and the next edit keeps it", async ({ page, context, baseURL }) => {
  const { id, kept } = await personEditor(context, baseURL!);
  await page.goto(`/admin/people/${id}`);
  // Every Server Action call fails, as when the network drops.
  await page.route("**/admin/people/*", (route) => (route.request().headers()["next-action"] ? route.abort() : route.continue()));
  await page.getByRole("button", { name: "Add an other name" }).click();
  await page.getByRole("textbox", { name: "Other name 1" }).fill("Tex");
  await expect(page.getByText("Your draft could not be kept on the server.")).toBeVisible();
  expect(await kept()).toBe(0);

  await page.unroute("**/admin/people/*");
  await page.getByRole("textbox", { name: "Other name 1" }).fill("Texas");
  await expect.poll(kept).toBe(1);
  await expect(page.getByText("Your draft could not be kept on the server.")).toBeHidden();
});

test("the form is locked while the review is open, and Back to editing unlocks it", async ({ page, context, baseURL }) => {
  const { id } = await personEditor(context, baseURL!);
  await page.goto(`/admin/people/${id}`);
  // A new name changes the person's address, so even one edit opens the review step.
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Renamed Lock Person");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review the changes" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "First name" })).toBeDisabled();

  await page.getByRole("button", { name: "Back to editing" }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: "First name" })).toBeEnabled();
});
