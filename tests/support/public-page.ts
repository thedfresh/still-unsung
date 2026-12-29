import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "./e2e";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The widths every page is checked at: the desktop, the tablet and the phone of the round 3 design. */
export const PAGE_WIDTHS = [1440, 768, 390] as const;

/** The page as it is now has no WCAG 2.2 AA violation and no sideways scroll. */
export async function expectCleanHere(page: Page, where = page.url()): Promise<void> {
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations, where).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${where}`).toBeLessThanOrEqual(0);
}

/**
 * Open `path` at the project's own size (phone, tablet or desktop), then at each of `PAGE_WIDTHS`,
 * and check each time: axe (the WCAG tags) and no sideways scroll. A width already checked is
 * not checked twice. The page keeps its own size afterwards.
 */
export async function checkPage(page: Page, path: string): Promise<void> {
  const own = page.viewportSize();
  const done = new Set<number>();
  if (own) {
    await page.goto(path);
    await expectCleanHere(page, `${path} at ${own.width} px`);
    done.add(own.width);
  }
  for (const width of PAGE_WIDTHS) {
    if (done.has(width)) continue;
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await expectCleanHere(page, `${path} at ${width} px`);
  }
  if (own) await page.setViewportSize(own);
}

/** The width of a record page's column (HSA-663): its body's content box, inside the padding. The tinted header spans the window. */
export async function recordColumnWidth(page: Page): Promise<number> {
  return page.locator("[data-record-body]").evaluate((el) => {
    const style = getComputedStyle(el);
    return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  });
}
