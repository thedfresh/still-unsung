import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { openGroup } from "../support/record-editor-e2e";

// HSA-408: Review and save opens in one modal frame. The page behind is dimmed and inert, Escape
// closes it, and focus returns to the button that opened it. One smoke test (HSA-472), at the tablet
// project's size. The frame's × Close, Escape, busy state and focus return are in `modal.test.tsx`;
// the lock of the form behind it is in `editor-form.test.tsx`; the lyric review that waits for a
// complete evidence choice is in `use-lyrics-draft.test.tsx`; Cancel in the Undo modal is in
// `undo-modal.test.tsx`. Invented data only.

test("Review and save is a modal: the page behind is inert, and Escape closes it and returns the focus", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  const suffix = randomBytes(4).toString("hex");
  await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [entity.id, "Modal Test Person", `modal-${suffix}`, `modal-test-person-${suffix}`]);
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);

  await page.goto(`/admin/people/${entity.id}`);
  // The name is in the "Names" card (HSA-536).
  await openGroup(page, "Names");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Modal Renamed Person");
  // One edit: the save bar's "Save 1 change". A new name changes the address, so the server asks for the review.
  const opener = page.getByRole("button", { name: "Save 1 change" });
  await opener.click();

  const modal = page.getByRole("dialog", { name: "Review the changes" });
  await expect(modal).toBeVisible();
  // Focus starts on the main action, inside the modal.
  await expect(modal.getByRole("button", { name: /^Save/ })).toBeFocused();
  // The page behind is inert.
  expect(await page.evaluate(() => document.querySelector("dialog")?.matches(":modal"))).toBe(true);
  const behind = page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: "Shows" });
  await expect(behind).not.toBeFocused();
  await behind.click({ force: true });
  await expect(page).toHaveURL(new RegExp(`/admin/people/${entity.id}$`));
  await expect(modal).toBeVisible();
  await expectCleanPage(page);

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(opener).toBeFocused();
});
