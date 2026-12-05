import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity } from "../support/show-builder";

// S15 and S18 in the show editor: the shows before and after this one in date order, the slug and
// the ID to copy, and rows added with "+" and Shift+Enter (the old add-a-segment form is gone).
// Invented data only. The editor is for desktop and tablet landscape; these tests run at desktop
// width.

/** Three shows on three days in a far year of their own, so no other test's show falls between them. */
async function seedThreeShows() {
  const tag = randomBytes(4).toString("hex");
  const year = 3000 + (parseInt(tag, 16) % 6000);
  const showType = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]))[0].id;
  const setType = (await query<{ id: number }>(`INSERT INTO set_types (name, "displayName") VALUES ($1, 'First set') RETURNING id`, [`set type ${tag}`]))[0].id;
  const show = async (day: number, slug: string | null) => {
    const id = await entity("SHOW");
    await query(`INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "showTypeId", "updatedAt") VALUES ($1, $2, $3, 1, $4, $5, now())`, [id, slug, year, day, showType]);
    return id;
  };
  const before = await show(1, null);
  const middle = await show(2, `${year}-01-02-${tag}`);
  const after = await show(3, null);
  const setId = await entity("SET");
  await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [setId, middle, setType]);
  return { year, tag, before, middle, after, slug: `${year}-01-02-${tag}` };
}

test.describe("the show editor's header and rows (S15, S18)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  });

  test("links the shows before and after, copies the slug and ID, and keeps the draft across them", async ({ page }) => {
    const seeded = await seedThreeShows();
    await page.goto(`/admin/shows/${seeded.middle}`);
    const nav = page.getByRole("navigation", { name: "Shows in date order" });
    await expect(nav.getByRole("link", { name: `← Previous show: Show ${seeded.year}-01-01` })).toHaveAttribute("href", `/admin/shows/${seeded.before}`);
    await expect(nav.getByRole("link", { name: `Next → show: Show ${seeded.year}-01-03` })).toHaveAttribute("href", `/admin/shows/${seeded.after}`);

    // The reference: the slug and the ID, each with a copy button.
    const reference = page.getByRole("group", { name: "Reference for an agent" });
    await expect(reference.getByText(seeded.slug, { exact: true })).toBeVisible();
    await reference.getByRole("button", { name: "Copy the slug" }).click();
    await expect(reference.getByText("Copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(seeded.slug);
    await reference.getByRole("button", { name: "Copy the ID" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(String(seeded.middle));

    // Rows come from the button, Shift+Enter and "+": the old form is gone.
    await expect(page.getByRole("form", { name: "Add a segment to set 1" })).toHaveCount(0);
    await page.getByRole("button", { name: "Add a row to set 1" }).click();
    const titles = page.getByRole("combobox", { name: /^Title of segment/ });
    await expect(titles).toHaveCount(1);
    await titles.first().fill(`Header song ${seeded.tag}`);
    await titles.first().press("Shift+Enter");
    await expect(titles).toHaveCount(2);
    await page.getByRole("button", { name: "Insert a row at the end of the set" }).click();
    await expect(titles).toHaveCount(3);
    await expect(page.getByText("Your draft stays on the server when you open another show.")).toBeVisible();
    await expectCleanPage(page);

    // The link keeps the draft on the server at once: a fresh load of the show finds it.
    await nav.getByRole("link", { name: /^Next → show/ }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.after}$`));
    await expect(page.getByRole("navigation", { name: "Shows in date order" }).getByRole("link", { name: /^← Previous show/ })).toBeVisible();
    await page.goto(`/admin/shows/${seeded.middle}`);
    await expect(page.getByText("A draft from an earlier visit is open.", { exact: false })).toBeVisible();
    await expect(page.getByRole("combobox", { name: /^Title of segment/ })).toHaveCount(3);
  });
});
