import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { addSet, addShow, entity, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-421: the title field of a setlist row takes its suggestions from the shared `useSuggestions`.
// The list that shows always belongs to the text in the box, so ↓ and Enter typed right after the
// last letter never pick from an older list. Invented data only. The editor is for desktop and
// tablet landscape; these tests run at desktop width.

/** How long every suggestions answer is held back, so the window with an older list is long and reliable. */
const ANSWER_DELAY_MS = 800;

/**
 * Three works for the old text "<tag> B" and two of them for the new text "<tag> Bet". The old list
 * is Bat, Beta, Beta Two; the fresh list is Beta, Beta Two. A ↓ taken from the old list is index 1,
 * which is Beta in the old list and Beta Two in the fresh list: the two lists give different works.
 */
async function seed() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  for (const title of [`${tag} Bat`, `${tag} Beta`, `${tag} Beta Two`]) {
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
    // Hold back every suggestions answer of this test (a Server Action POST that carries the tag).
    await page.route("**/admin/shows/**", async (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.headers()["next-action"] && (request.postData() ?? "").includes(tag)) {
        await new Promise((resolve) => setTimeout(resolve, ANSWER_DELAY_MS));
      }
      await route.continue();
    });
    await page.goto(`/admin/shows/${showId}`);
    await page.getByRole("button", { name: "Add a row to set 1" }).click();
    const title = page.getByRole("combobox", { name: /^Title of segment 1/ });
    await title.fill(`${tag} B`);
    const options = page.getByRole("listbox", { name: /^Works for segment 1/ }).getByRole("option");
    await expect(options).toHaveCount(3);
    await expect(options.nth(1)).toContainText("Beta");

    // Type on and press ↓ Enter at once, while the answer for the longer text is still on its way.
    // Old hook: the old list stays, ↓ makes index 1 the highlight, and Enter applies it to the fresh
    // list, so Beta Two is picked. Now: no old list is offered, ↓ does nothing, and Enter picks the
    // first option of the fresh list, Beta.
    await title.pressSequentially("et");
    await title.press("ArrowDown");
    await title.press("Enter");
    await expect(page.getByRole("combobox", { name: `Title of segment 1 ${tag} Beta`, exact: true })).toBeVisible();
  });
});
