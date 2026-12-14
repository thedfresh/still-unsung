import { randomBytes } from "node:crypto";
import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { entity, row, songWorkKind } from "../support/show-builder";
import { openGroup } from "../support/record-editor-e2e";

// HSA-437: the record frame of a work and a person: a header, the sections as groups (HSA-517), and
// the shared save bar. One smoke test (HSA-472), at the tablet project's size: the work opens, one
// edit saves at once from the bar, and the saved text shows. The header (pills, neighbours, Lyrics
// link, ⋯ menu) is in `work-editor.test.tsx` and `editor-form.test.tsx`. The bar's states (Discard asks
// first, "Some unsaved changes", "1 problem") are in `draft-bar.test.tsx`, `save-bar.test.tsx` and
// `editor-form.test.tsx`. The counts behind the pills are in `tests/db/work-editor.test.ts`.
// Invented data only.

test("a work opens in the frame, and one edit saves at once from the save bar", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const title = `Frame Song ${randomBytes(4).toString("hex")}`;
  const id = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [id, title, await songWorkKind()]);

  await page.goto(`/admin/works/${id}`);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toContainText(title);
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await expect(bar.getByText("No unsaved changes")).toBeVisible();

  // The groups start as summaries (HSA-517): the page text opens from its group.
  await openGroup(page, "Page text and visibility");
  await page.getByRole("textbox", { name: /^Page text/ }).fill("One edit, saved at once.");
  await expect(bar.getByText("1 unsaved change")).toBeVisible();
  await bar.getByRole("button", { name: "Save 1 change" }).click();
  await expect(bar.getByText("No unsaved changes")).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^Page text/ })).toHaveValue("One edit, saved at once.");
});
