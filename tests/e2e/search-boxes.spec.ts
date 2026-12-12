import { expect, test } from "../support/e2e";
import { seedPublicSongs } from "../support/public-song-seed";

// HSA-406: a public list narrows as you type and the address keeps the search. The song list
// filters in the browser (HSA-443): a row left out is hidden, not removed. The admin's search
// boxes are in admin-search-boxes.spec.ts. Invented data only.

test.describe("a public list narrows as you type (HSA-406)", () => {
  test("typing in the song list filters the rows and the address, with no button press", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}`);
    const opener = page.getByRole("link", { name: fixture.titles.opener, exact: true });
    const main = page.getByRole("link", { name: fixture.titles.main, exact: true });
    await expect(opener).toBeVisible();
    await expect(main).toBeVisible();

    await page.getByRole("searchbox", { name: "Search titles" }).fill(fixture.titles.main);
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(fixture.titles.main);
    await expect(opener).toBeHidden();
    await expect(main).toBeVisible();
  });
});
