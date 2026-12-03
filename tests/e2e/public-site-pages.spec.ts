import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { entity, row } from "../support/show-builder";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PAGES = ["/", "/about", "/contact", "/credits", "/shows-that-werent", "/gone", "/no-such-page"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("guide pages", () => {
  test("a guide page shows its record's title and its text through the text module", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const guideId = await entity("GUIDE_PAGE");
    const body = `How to read a setlist ${tag}.\n\nSee [[guide:missing-${tag}|a page that does not exist]].`;
    await row("guide_pages", ["id", "title", "body", "slug"], [guideId, `Reading the archive ${tag}`, body, `reading-${tag}`]);
    await page.goto(`/guides/reading-${tag}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Reading the archive ${tag}`);
    await expect(page.getByText(`How to read a setlist ${tag}.`)).toBeVisible();
    // The wikilink to a missing page is plain words, never a link.
    await expect(page.getByText("a page that does not exist")).toBeVisible();
    await expect(page.getByRole("link", { name: "a page that does not exist" })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  });
});

test.describe("site pages", () => {
  for (const path of PAGES) {
    test(`${path} has one h1, no violations and no sideways scroll`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
      await noSidewaysScroll(page);
    });
  }
});
