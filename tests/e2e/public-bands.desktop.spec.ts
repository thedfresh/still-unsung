import { expect, test } from "../support/e2e";
import { seedPublicBands } from "../support/public-band-seed";
import { checkPage } from "../support/public-page";

// Desktop only (playwright.config.ts): the test sets its own widths, 1440 px and 390 px.
test.describe("public band and people pages at two widths", () => {
  test("the person page has fact tiles and an appearances table; its rows are blocks at 390 px with no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicBands();
    const path = `/people/${fixture.slugs.gus}`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    await expect(page.locator("article > header").getByText(`flute ${fixture.tag}`)).toBeVisible();
    for (const label of ["Documented shows", "Only documented appearance"]) await expect(page.getByRole("term").filter({ hasText: label })).toBeVisible();
    const table = page.getByRole("table", { name: "Appearances" });
    const row = table.locator("tbody tr");
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("link", { name: "1978-05-01" })).toHaveAttribute("href", `/shows/${fixture.showSlugs.guest}`);
    await expect(row.getByRole("cell", { name: "Guest, possible" })).toBeVisible();
    await expect(row.getByRole("link", { name: fixture.names.duet })).toBeVisible();
    await expect(row.getByRole("link", { name: fixture.names.reel })).toHaveCount(0);
    const tableBox = (await table.boundingBox())!;
    const headerBox = (await page.locator("article > header").boundingBox())!;
    expect(Math.abs(tableBox.width - headerBox.width)).toBeLessThanOrEqual(2);
    await checkPage(page, path);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/people/${fixture.slugs.jane}`);
    const rows = page.getByRole("table", { name: "Appearances" }).locator("tbody tr");
    await expect(rows).toHaveCount(2);
    expect(await rows.evaluateAll((all) => all.map((one) => getComputedStyle(one).display))).toEqual(["block", "block"]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
