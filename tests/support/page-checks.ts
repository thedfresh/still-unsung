import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "./e2e";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The page has no WCAG 2.2 AA violation and no sideways scroll, at the width of the current project. */
export async function expectAccessibleAndFits(page: Page): Promise<void> {
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
