import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { chooseFromMenu, countRecord } from "../support/record-editor-e2e";
import { addNote, entity, row, songWorkKind } from "../support/show-builder";

// HSA-402: "Delete this …" in the record editors. One smoke test (HSA-472), for the work editor: the
// review lists what goes, one save deletes it all, the list says what went, and Undo brings it back.
// Every kind, what blocks a delete and the agent's delete are in `tests/db/record-delete.test.ts` and
// `tests/db/record-delete-blocks.test.ts`. Invented data only.

test("work: lists what goes, deletes it in one save, says what went on the list, and Undo brings it back", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const id = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [id, `Wren ${tag}`, await songWorkKind()]);
  await row("passages", ["id", "workId", "label", "role"], [await entity("PASSAGE"), id, "verse 1", "VERSE"]);
  await addNote(`A remark ${tag}`, false, id);
  const name = `work "Wren ${tag}"`;
  const goes = "1 passage, 1 note";

  await page.goto(`/admin/works/${id}`);
  await chooseFromMenu(page, "work", "Delete this work…");
  const review = page.getByRole("dialog", { name: "Delete this work" });
  await expect(review).toContainText(`These go with it, in the same save: ${goes}.`);

  await review.getByRole("button", { name: `Delete the ${name}` }).click();
  await expect(page).toHaveURL(/\/admin\/works\?deleted=\d+$/);
  await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toContainText(`Deleted the ${name}, with ${goes}.`);
  expect(await countRecord("works", id)).toBe(0);

  await page.getByRole("link", { name: `Undo the delete of the ${name}` }).click();
  await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
  await page.getByRole("button", { name: "Confirm undo" }).click();
  await expect.poll(() => countRecord("works", id)).toBe(1);
});
