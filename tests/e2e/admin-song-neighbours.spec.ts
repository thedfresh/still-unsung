import { randomBytes } from "node:crypto";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { entity, songWorkKind } from "../support/show-builder";

// HSA-404: the song editor's previous and next links step through the works list's order
// (alphabetical by sort title). One smoke test (HSA-472): Next opens the song after. The order (a
// leading "The" is ignored, the ends of the list) is in `tests/db/admin-list-filters.test.ts`; the
// links that wait while the draft has unsaved changes are in `work-editor.test.tsx` and
// `neighbour-links.test.tsx`. Invented data only: three songs "Grooming Song <tag> …".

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

test("the song editor's Next link opens the song after, by sort title", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const seeded = await seedThreeSongs();
  await page.goto(`/admin/works/${seeded.middle}`);
  // Opened with no index params: the links step through the Songs index as it opens (HSA-516).
  const nav = page.getByRole("navigation", { name: "Songs in this list" });
  await expect(nav.getByRole("link", { name: `← Previous song: Grooming Song ${seeded.tag} A` })).toHaveAttribute("href", `/admin/works/${seeded.first}`);
  await nav.getByRole("link", { name: `Next → song: Grooming Song ${seeded.tag} C` }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/works/${seeded.last}$`));
  await expect(page.getByRole("navigation", { name: "Songs in this list" }).getByRole("link", { name: `← Previous song: The Grooming Song ${seeded.tag} B` })).toBeVisible();
});
