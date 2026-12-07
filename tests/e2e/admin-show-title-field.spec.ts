import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { addSet, addShow, entity, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-421: the title field of a setlist row takes its suggestions from the shared `useSuggestions`.
// The list that shows always belongs to the text in the box, so ↓ and Enter typed right after the
// last letter never pick from an older list. Invented data only. The editor is for desktop and
// tablet landscape; these tests run at desktop width.

async function seed() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  for (const title of [`${tag} Bolt`, `${tag} Bolt Zeta`]) {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, title, kind]);
  }
  const showId = await addShow({ slug: `title-field-${tag}`, year: 1982, month: 5, day: 9 });
  await addSet(showId, await testSetType(tag));
  return { tag, showId };
}

test.describe("the title field of a setlist row (HSA-421)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("↓ and Enter typed straight after more text pick from the list of the new text, not an older one", async ({ page }) => {
    const { tag, showId } = await seed();
    await page.goto(`/admin/shows/${showId}`);
    await page.getByRole("button", { name: "Add a row to set 1" }).click();
    const title = page.getByRole("combobox", { name: /^Title of segment 1/ });
    await title.fill(`${tag} Bolt`);
    const list = page.getByRole("listbox", { name: /^Works for segment 1/ });
    await expect(list.getByRole("option")).toHaveCount(2);

    // Type on and press ↓ ↓ Enter at once, before the answer for the longer text can arrive.
    await title.pressSequentially(" Z");
    await title.press("ArrowDown");
    await title.press("ArrowDown");
    await title.press("Enter");
    await expect(page.getByRole("combobox", { name: `Title of segment 1 ${tag} Bolt Zeta` })).toBeVisible();
  });
});
