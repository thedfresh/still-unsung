import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expectUndoInHistory, openGroups, saveFrameDraft } from "../support/record-editor-e2e";
import { seedShowForReview } from "../support/show-review-seed";

// One smoke test for the work editor (HSA-472): it opens, saves one change and shows the result. What
// the editor saves (credits, a new person in a credit, the source links, nothing to save) is in
// `tests/db/work-editor.test.ts`, `tests/db/new-person.test.ts`, `work-editor.test.tsx` and
// `editor-form.test.tsx`. Invented data
// only.

test("the work editor loads without violations, saves a change, and lists it with an Undo link", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const seeded = await seedShowForReview();
  const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [seeded.workTitle]);
  await page.goto(`/admin/works/${work.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(seeded.workTitle);
  await openGroups(page);
  await expectCleanPage(page);

  const pageText = page.getByRole("textbox", { name: /^Page text/ });
  await pageText.fill("A note for readers.");
  await saveFrameDraft(page);
  await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeVisible();
  await expect(pageText).toHaveValue("A note for readers.");
  await expectUndoInHistory(page, "work");
});
