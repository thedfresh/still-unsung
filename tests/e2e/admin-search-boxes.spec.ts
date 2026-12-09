import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity } from "../support/show-builder";

// HSA-406: an admin list narrows as you type and remembers its search. One smoke test (HSA-472). The
// record picker is in `record-picker.test.tsx` (the options with "+ new" last, a pick, the chosen
// record's display) and the drop-down's keys are in `combobox.test.tsx`. The list's stored search
// is in `entity-list-pane.test.tsx`.
// The public lists are in search-boxes.spec.ts. Invented data only.

test("the box and the list agree after Back and after coming back by the address; × clears the search", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const names = { alpha: `Invented Alpha ${tag}`, beta: `Invented Beta ${tag}` };
  for (const name of Object.values(names)) await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [await entity("BAND"), name]);

  await page.goto("/admin/bands");
  const box = page.getByRole("searchbox", { name: "Search by name" });
  const alpha = page.getByRole("link", { name: names.alpha, exact: true });
  const beta = page.getByRole("link", { name: names.beta, exact: true });

  await box.fill(tag);
  await expect(alpha).toBeVisible();
  await expect(beta).toBeVisible();
  await box.fill(names.alpha);
  await expect(page).toHaveURL(/q=Invented\+Alpha/);
  await expect(beta).toHaveCount(0);

  // Open a record and come back with Back: the search is still in the box and the list.
  await alpha.click();
  await expect(page).toHaveURL(/\/admin\/bands\/\d+/);
  await page.goBack();
  await expect(box).toHaveValue(names.alpha);
  await expect(alpha).toBeVisible();
  await expect(beta).toHaveCount(0);

  // Come back by the list's own address: the last search returns to the address, the box and the list.
  await page.goto("/admin/bands");
  await expect(page).toHaveURL(/q=Invented\+Alpha/);
  await expect(box).toHaveValue(names.alpha);

  // The × clears the search and the remembered one.
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(box).toHaveValue("");
  await expect(page).not.toHaveURL(/q=/);
  await page.goto("/admin/bands");
  await expect(box).toHaveValue("");
  await expect(page).not.toHaveURL(/q=/);
});
