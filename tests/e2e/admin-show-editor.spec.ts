import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity } from "../support/show-builder";

// HSA-470: the one smoke test of the show editor. It opens the editor, changes one fact, saves,
// and checks that the page shows the result. What the editor shows, sends and writes is tested in
// unit, component and database tests (docs/TESTING.md, End-to-end tests). Invented data only.

test("the show editor opens, saves one change and shows it after a reload", async ({ context, baseURL, page }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const typeId = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]))[0].id;
  const otherId = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Party ${tag}`]))[0].id;
  const showId = await entity("SHOW");
  await query(`INSERT INTO shows (id, "dateYear", "showTypeId", "updatedAt") VALUES ($1, 1980, $2, now())`, [showId, typeId]);

  await page.goto(`/admin/shows/${showId}`);
  const form = page.getByRole("region", { name: "The show", exact: true });
  await expect(form.getByRole("textbox", { name: "Date", exact: true })).toHaveValue("1980");
  await form.getByRole("combobox", { name: "Show type" }).selectOption(String(otherId));
  await expectCleanPage(page);

  // The save bar counts the change first (HSA-451, HSA-493): wait for that count, not for a fixed time.
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toContainText("1 unsaved change");
  await bar.getByRole("button", { name: "Save 1 change" }).click();
  await expect(bar).toContainText("No unsaved changes");
  expect((await query<{ showTypeId: number }>(`SELECT "showTypeId" FROM shows WHERE id = $1`, [showId]))[0].showTypeId).toBe(otherId);

  await page.reload();
  await expect(page.getByRole("region", { name: "The show", exact: true }).getByRole("combobox", { name: "Show type" })).toHaveValue(String(otherId));
});
