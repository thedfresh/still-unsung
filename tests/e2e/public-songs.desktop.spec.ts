import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicSongs } from "../support/public-song-seed";

// Desktop only (playwright.config.ts): the sort headings are hidden under 640 px, where a line of
// links stands in for them, and the width test sets its own widths, 1440 px and 390 px.
test.describe("public song pages at desktop width", () => {
  test("the Date, Band and Gap headings sort; a second click reverses; a row that does not count has no gap", async ({ page }) => {
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;
    await page.goto(path);
    const table = page.getByRole("table", { name: "Every documented performance" });
    const kinds =() => table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => row.querySelector("td:nth-child(8)")?.textContent ?? ""));
    // Date order by default: the fragment sits between the two counted plays and has a dash in the Gap cell.
    const fragment = table.locator("tbody tr").filter({ hasText: "fragment" });
    await expect(fragment.locator("td").nth(6)).toHaveText("—");
    await expect(fragment).toHaveAttribute("data-muted", "true");
    expect((await kinds())[1]).toContain("fragment");
    await table.getByRole("columnheader", { name: "Date" }).getByRole("link").click();
    await expect(page).toHaveURL(/dir=desc/);
    await expect(table.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
    expect((await kinds())[0]).toContain("soundcheck");
    await table.getByRole("columnheader", { name: "Gap" }).getByRole("link").click();
    await expect(page).toHaveURL(/sort=gap/);
    // The only counted play with a gap comes first; the rows with a dash follow.
    await expect(table.locator("tbody tr").first().locator("td").nth(6)).toHaveText(/^\d+$/);
    await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);
  });

  test("the performance table is full width at 1440 px, and its rows are blocks at 390 px with no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    const path = `/songs/${fixture.slugs.main}`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const table = page.getByRole("table", { name: "Every documented performance" });
    await expect(table.getByRole("row")).toHaveCount(5);
    const tableBox = (await table.boundingBox())!;
    const headerBox = (await page.locator("article > header").boundingBox())!;
    // The table spans the whole column of the page, with no side column beside it.
    expect(Math.abs(tableBox.width - headerBox.width)).toBeLessThanOrEqual(2);
    expect(await table.locator("tbody tr").first().evaluate((row) => getComputedStyle(row).display)).toBe("table-row");
    await expect(table.getByRole("cell", { name: "Only documented performance" })).toHaveCount(0);
    await expect(table.getByRole("cell", { name: "Last documented performance" })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const rows = page.getByRole("table", { name: "Every documented performance" }).locator("tbody tr");
    await expect(rows).toHaveCount(4);
    expect(await rows.evaluateAll((all) => all.map((row) => getComputedStyle(row).display))).toEqual(["block", "block", "block", "block"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
