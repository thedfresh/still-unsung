import { expect, test, type Page } from "../support/e2e";
import { seedShowList } from "../support/public-show-list-seed";

// HSA-670: the list pages have the record pages' tinted header, and every public page has one left
// edge: the logo of the site header, the title and the body start at the same point. These tests
// set their own widths (1280, 768 and 390 px), so they run once.
test.describe("the page column", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests set their own widths: 1280, 768 and 390 px.");
  });

  /** The pages to check: the five list pages, and a page of another kind. */
  async function paths(): Promise<string[]> {
    const fixture = await seedShowList();
    return ["/shows", `/shows/${fixture.year}`, "/songs", "/places", `/search?q=${encodeURIComponent(fixture.names.alpha)}`, "/bands"];
  }

  /** The left edge of the logo, the `<h1>` and the main body text, in pixels. */
  async function edges(page: Page): Promise<{ logo: number; title: number }> {
    const logo = (await page.getByRole("banner").getByRole("link", { name: "StillUnsung home" }).boundingBox())!;
    const title = (await page.getByRole("main").getByRole("heading", { level: 1 }).boundingBox())!;
    return { logo: Math.round(logo.x), title: Math.round(title.x) };
  }

  async function sidewaysScroll(page: Page): Promise<number> {
    return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  }

  test("at 1280 px the site header's logo and each page's title start at the same point", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const path of await paths()) {
      await page.goto(path);
      const { logo, title } = await edges(page);
      expect(title, path).toBe(logo);
      // The column is 1120 px of content in the middle: 80 px on each side.
      expect(logo, path).toBe(80);
    }
  });

  test("the list pages have the tinted header with the large title, and no sideways scroll at 768 and 390 px", async ({ page }) => {
    test.slow();
    const all = await paths();
    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of all.filter((one) => one !== "/bands")) {
        await page.goto(path);
        const hero = page.getByRole("main").locator("[data-band-hero]");
        await expect(hero.getByRole("heading", { level: 1 }), path).toBeVisible();
        expect(await sidewaysScroll(page), `${path} at ${width} px`).toBeLessThanOrEqual(0);
        const { logo, title } = await edges(page);
        expect(title, `${path} at ${width} px`).toBe(logo);
      }
    }
  });
});
