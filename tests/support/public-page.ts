import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "./e2e";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The widths every public page is checked at: the desktop and the phone of the round 3 design. */
export const PAGE_WIDTHS = [1440, 390] as const;

/** The page as it is now has no WCAG 2.2 AA violation and no sideways scroll. */
export async function expectCleanHere(page: Page, where = page.url()): Promise<void> {
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations, where).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${where}`).toBeLessThanOrEqual(0);
}

/**
 * Open `path` at 1440 px and at 390 px, and check each time: axe (the WCAG tags) and no sideways
 * scroll. The page keeps its own size afterwards, so a test can go on at its project's width.
 */
export async function checkPage(page: Page, path: string): Promise<void> {
  const own = page.viewportSize();
  for (const width of PAGE_WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await expectCleanHere(page, `${path} at ${width} px`);
  }
  if (own) await page.setViewportSize(own);
}
