import { randomBytes } from "node:crypto";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expect, test } from "../support/e2e";
import { saveFrameDraft } from "../support/record-editor-e2e";
import { entity, songWorkKind } from "../support/show-builder";

// HSA-404: the song editor's previous and next links step through the works list's order
// (alphabetical by sort title), and wait while the draft has unsaved changes. Invented data only:
// three songs "Grooming Song <tag> …", one with a leading "The" that the sort ignores.

async function seedThreeSongs() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const song = async (title: string) => {
    const id = await entity("WORK");
    await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, $2, $3, now())`, [id, title, kind]);
    return id;
  };
  // Made out of order: the list order comes from the titles, not the IDs.
  const last = await song(`Grooming Song ${tag} C`);
  const middle = await song(`The Grooming Song ${tag} B`);
  const first = await song(`Grooming Song ${tag} A`);
  return { tag, first, middle, last };
}

test.describe("the song editor's previous and next links (HSA-404)", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("link the songs before and after by sort title, and wait while the draft has unsaved changes", async ({ page }) => {
    const seeded = await seedThreeSongs();
    await page.goto(`/admin/works/${seeded.middle}`);
    const nav = page.getByRole("navigation", { name: "Songs in the works list's order" });
    const previous = nav.getByRole("link", { name: `← Previous song: Grooming Song ${seeded.tag} A` });
    const next = nav.getByRole("link", { name: `Next → song: Grooming Song ${seeded.tag} C` });
    await expect(previous).toHaveAttribute("href", `/admin/works/${seeded.first}`);
    await expect(next).toHaveAttribute("href", `/admin/works/${seeded.last}`);
    await expectCleanPage(page);

    // An unsaved change: both links wait, and say why.
    await page.getByRole("textbox", { name: /^Page text/ }).fill("A grooming note.");
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await expect(next).not.toHaveAttribute("href", /./);
    await expect(previous).toHaveAttribute("aria-disabled", "true");
    await expect(next).toHaveAccessibleDescription("Save or discard your changes first.");
    await expectCleanPage(page);

    // Saved, the links open again: Next goes to the song after.
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(next).not.toHaveAttribute("aria-disabled", "true");
    await next.click();
    await expect(page).toHaveURL(new RegExp(`/admin/works/${seeded.last}$`));
    await expect(page.getByRole("navigation", { name: "Songs in the works list's order" }).getByRole("link", { name: `← Previous song: The Grooming Song ${seeded.tag} B` })).toBeVisible();
  });
});
