import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

// HSA-435: the catalogue's list pane beside the record. One smoke test (HSA-472): the Lists tab
// opens, a value saves at once, and the list shows it. The tabs, the pane's search and scroll, the
// new-record form and the deleted line are in component and database tests (docs/TESTING.md).
// Invented data only.

test("the Lists tab opens a list, saves a value at once, and shows the evidence line", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/lists");
  const list = page.getByRole("complementary", { name: "List" });
  await list.getByRole("link", { name: "Set types" }).click();
  await expect(page).toHaveURL(/\/admin\/lists\/set-types$/);
  await expect(page.getByText("Evidence for every change on this list:")).toBeVisible();

  const name = `Invented set type ${randomBytes(4).toString("hex")}`;
  await page.getByRole("form", { name: "Add a set type" }).getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await page.getByRole("textbox", { name: "Display name (optional)" }).last().fill(name);
  await page.getByRole("button", { name: "Add set type" }).click();
  await expect.poll(async () => (await query(`SELECT 1 FROM set_types WHERE name = $1`, [name])).length).toBe(1);
  await expect(list).toBeVisible();
});
