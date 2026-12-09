import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { chooseFromMenu, countRecord } from "../support/record-editor-e2e";
import { addNote, addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-403: "Merge into another …" in a record editor. One smoke test (HSA-472), for the work editor:
// pick the work to keep, read what moves, merge in one save, land on the kept work with its line and
// Undo, and the old address redirects. Every kind, the refusals and the twins are in
// `tests/db/record-merge.test.ts`. Invented data only.

test("work: pick the one to keep, read what moves, merge in one save, the old address redirects, and Undo puts both back", async ({ page, request, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const loser = await entity("WORK");
  await row("works", ["id", "title", "workKindId", "slug"], [loser, `Wren ${tag}`, kind, `wren-${tag}`]);
  const keeper = await entity("WORK");
  await row("works", ["id", "title", "workKindId", "slug"], [keeper, `Kestrel ${tag}`, kind, `kestrel-${tag}`]);
  const showId = await addShow({ slug: `record-merge-${tag}`, ...(await freeDate()) });
  await addSegment(await addSet(showId, await testSetType(tag)), "a", { workId: loser });
  await addNote(`A remark ${tag}`, false, loser);

  await page.goto(`/admin/works/${loser}`);
  await chooseFromMenu(page, "work", "Merge into another work…");
  const review = page.getByRole("dialog", { name: "Merge this work into another" });
  await review.getByRole("button", { name: "Find work" }).click();
  await review.getByRole("combobox", { name: "Search work by name" }).fill(`Kestrel ${tag}`);
  await review.getByRole("option", { name: new RegExp(`^Kestrel ${tag}`) }).click();
  await expect(review).toContainText("These move, in the same save: 1 row, 1 note.");
  await expect(review).toContainText(`/songs/wren-${tag} sends readers to /songs/kestrel-${tag}.`);

  await review.getByRole("button", { name: `Merge into the work "Kestrel ${tag}"` }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/works/${keeper}\\?merged=\\d+$`));
  await expect(page.getByRole("status").filter({ hasText: "Merged" })).toContainText(`Merged the work "Wren ${tag}" into this work.`);
  expect(await countRecord("works", loser)).toBe(0);
  const moved = await request.get(`/songs/wren-${tag}`, { maxRedirects: 0 });
  expect(moved.status()).toBe(301);

  await page.getByRole("link", { name: `Undo the merge of the work "Wren ${tag}"` }).click();
  await page.getByRole("button", { name: "Confirm undo" }).click();
  await expect.poll(() => countRecord("works", loser)).toBe(1);
});
