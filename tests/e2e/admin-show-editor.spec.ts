import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { waitForHydration } from "../support/hydrated";
import { entity } from "../support/show-builder";
import { openGroup } from "../support/record-editor-e2e";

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
  await openGroup(page, "The show");
  const form = page.getByRole("region", { name: "The show", exact: true });
  await expect(form.getByRole("textbox", { name: "Date", exact: true })).toHaveValue("1980");
  // A choice made before the page hydrates is lost: wait until the select is live.
  const type = form.getByRole("combobox", { name: "Show type" });
  await waitForHydration(type);
  await type.selectOption(String(otherId));
  await expectCleanPage(page);

  // The save bar counts the change first (HSA-451, HSA-493): wait for that count, not for a fixed time.
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toContainText("1 unsaved change");
  await bar.getByRole("button", { name: "Save 1 change" }).click();
  await expect(bar).toContainText("No unsaved changes");
  expect((await query<{ showTypeId: number }>(`SELECT "showTypeId" FROM shows WHERE id = $1`, [showId]))[0].showTypeId).toBe(otherId);

  await page.reload();
  await openGroup(page, "The show");
  await expect(page.getByRole("region", { name: "The show", exact: true }).getByRole("combobox", { name: "Show type" })).toHaveValue(String(otherId));
});

// HSA-512: the bill is on the one row pattern. Alt ↓ on an act's drag handle moves it down; the
// save stores the new order.
// Off until HSA-543: since HSA-528 one move is one change, so "Review and save" does not show.
test.fixme("an act of the bill moves down by Alt ↓ and the save stores the new order", async ({ context, baseURL, page }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const typeId = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]))[0].id;
  const showId = await entity("SHOW");
  await query(`INSERT INTO shows (id, "dateYear", "showTypeId", "updatedAt") VALUES ($1, 1981, $2, now())`, [showId, typeId]);
  const acts: Array<{ band: number; name: string }> = [];
  for (const [position, name] of [`Invented Headliners ${tag}`, `Invented Openers ${tag}`].entries()) {
    const band = await entity("BAND");
    await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [band, name]);
    const billId = await entity("BILL_ENTRY");
    await query(`INSERT INTO bill_entries (id, "showId", "actBandId", role, position, "updatedAt") VALUES ($1, $2, $3, 'HEADLINER', $4, now())`, [billId, showId, band, position + 1]);
    acts.push({ band, name });
  }

  await page.goto(`/admin/shows/${showId}`);
  // The bill is a group inside "The show", above the setlist (HSA-503).
  await openGroup(page, "The show");
  await openGroup(page, "The bill");
  const bill = page.getByRole("list", { name: "The bill" });
  const handle = bill.getByRole("img", { name: `Drag ${acts[0].name} on the bill` });
  await waitForHydration(handle);
  await handle.focus();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(bill.getByRole("listitem").first()).toContainText(acts[1].name);

  // A move changes two positions, so the save goes through the review.
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await bar.getByRole("button", { name: "Review and save" }).click();
  await page.getByRole("button", { name: /^Save \d+ changes$/ }).click();
  await expect(bar).toContainText("No unsaved changes");
  const stored = await query<{ actBandId: number }>(`SELECT "actBandId" FROM bill_entries WHERE "showId" = $1 ORDER BY position`, [showId]);
  expect(stored.map((row) => row.actBandId)).toEqual([acts[1].band, acts[0].band]);
});
