import { randomBytes } from "node:crypto";
import { seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { expect, test } from "../support/e2e";
import { addShow } from "../support/show-builder";

// HSA-404: the admin show list filters for shows that are not public and for the show status.
// Invented data only: four shows in a far year of their own, so the year search finds only them.

async function seedFourShows() {
  const tag = randomBytes(4).toString("hex");
  const year = 3000 + (parseInt(tag, 16) % 6000);
  await addShow({ slug: `filters-${tag}-1`, year, month: 1, day: 1 });
  await addShow({ slug: `filters-${tag}-2`, year, month: 1, day: 2, isPublic: false });
  await addShow({ slug: `filters-${tag}-3`, year, month: 1, day: 3, status: "CANCELED" });
  await addShow({ slug: `filters-${tag}-4`, year, month: 1, day: 4, status: "CANCELED", isPublic: false });
  return { year };
}

test.describe("the admin show list's filters (HSA-404)", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("filter by the public mark and by status, together, and keep both on the address", async ({ page }) => {
    const { year } = await seedFourShows();
    // The rows are in the list pane: each one is a link named by its date.
    const edits = page.getByRole("complementary", { name: "List" }).getByRole("listitem").getByRole("link");
    const dates = async () => (await edits.evaluateAll((links) => links.map((link) => link.textContent))).sort();
    await page.goto(`/admin/shows?q=${year}`);
    await expect(edits).toHaveCount(4);

    await page.getByRole("combobox", { name: "Public mark" }).selectOption({ label: "Not public only" });
    await expect(page).toHaveURL(/notPublic=1/);
    await expect(edits).toHaveCount(2);
    expect(await dates()).toEqual([`${year}-01-02`, `${year}-01-04`]);

    await page.getByRole("combobox", { name: "Status" }).selectOption({ label: "Canceled" });
    await expect(page).toHaveURL(/status=CANCELED/);
    await expect(edits).toHaveCount(1);
    expect(await dates()).toEqual([`${year}-01-04`]);
    await expect(page.getByRole("status")).toHaveText("1 show. Page 1 of 1.");
    await expectCleanPage(page);

    // The status alone, from the address: both canceled shows, public or not.
    await page.goto(`/admin/shows?q=${year}&status=CANCELED`);
    await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue("CANCELED");
    await expect(page.getByRole("combobox", { name: "Public mark" })).toHaveValue("");
    await expect(edits).toHaveCount(2);
    expect(await dates()).toEqual([`${year}-01-03`, `${year}-01-04`]);
  });
});
