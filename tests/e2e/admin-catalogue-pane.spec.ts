import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";

// HSA-435: the catalogue's list pane beside the record. One smoke test (HSA-472): the Lists tab
// opens, a value saves at once, and the page shows it. The test reads the page, not the database.
// The tabs, the pane's rows, search and deleted line are in `entity-list-pane.test.tsx`,
// `tab-nav.test.tsx` and `new-record-form.test.tsx`. The saves are in `tests/db/admin-lists.test.ts`.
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
  // HSA-511: "+ Add a set type" at the end of the list opens the form.
  await page.getByRole("button", { name: "Add a set type" }).click();
  await page.getByRole("form", { name: "Add a set type" }).getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await page.getByRole("textbox", { name: "Display name (optional)" }).last().fill(name);
  await page.getByRole("button", { name: "Add set type" }).click();
  // The page shows the new value as a row of the list, and the add form closes again.
  await expect(page.getByRole("button", { name: `Edit ${name}`, exact: true })).toBeVisible();
  await expect(page.getByRole("form", { name: "Add a set type" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a set type" })).toBeVisible();
  await expect(list.getByRole("link", { name: "Set types" })).toHaveAttribute("aria-current", "page");
});
