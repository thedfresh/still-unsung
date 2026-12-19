import { expect, test, type Page } from "../support/e2e";
import { seedShowList } from "../support/public-show-list-seed";
import { chooseBand } from "../support/show-filters";

// HSA-423: Back from a record returns to the same place in a long list. Each test runs at phone,
// tablet and desktop widths. The viewport is short, so even the five invented shows scroll.

/** Scroll until the link's row is near the top of the window, then give the scroll position and the row's height. */
async function scrollToRow(page: Page, href: string): Promise<{ before: number; rowHeight: number }> {
  const link = page.locator(`a[href="${href}"]`).first();
  await expect(link).toBeVisible();
  await link.evaluate((element) => element.scrollIntoView({ block: "start" }));
  const before = await page.evaluate(() => window.scrollY);
  const rowHeight = (await link.evaluate((element) => (element.closest("li, tr, article") ?? element).getBoundingClientRect().height)) || 80;
  return { before, rowHeight };
}

/** Open the show from its row, go Back, and check the position (±1 row) and the row in view. */
async function openAndGoBack(page: Page, href: string, before: number, rowHeight: number) {
  const link = page.locator(`a[href="${href}"]`).first();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await page.goBack();
  await expect(page.locator(`a[href="${href}"]`).first()).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before - rowHeight);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before + rowHeight);
}

test.describe("Back from a show keeps the place in a list", () => {
  test.beforeEach(async ({ page }) => {
    const size = page.viewportSize();
    await page.setViewportSize({ width: size?.width ?? 1024, height: 360 });
  });

  test("a year page", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto(`/shows/${fixture.year}`);
    const href = `/shows/${fixture.shows[5]}`;
    const { before, rowHeight } = await scrollToRow(page, href);
    expect(before).toBeGreaterThan(0);
    await openAndGoBack(page, href, before, rowHeight);
  });

  test("the shows finder with a year range", async ({ page }) => {
    const fixture = await seedShowList();
    // With no filter the finder lists nothing (HSA-592); a year range lists the year.
    await page.goto(`/shows?date=${fixture.year}--${fixture.year}`);
    const href = `/shows/${fixture.shows[5]}`;
    const { before, rowHeight } = await scrollToRow(page, href);
    expect(before).toBeGreaterThan(0);
    await openAndGoBack(page, href, before, rowHeight);
  });

  test("the shows index with a band chosen keeps the band and the place", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto("/shows");
    // The finder's band chips (HSA-592); the form writes the address with a replace.
    await chooseBand(page, "Guest Appearances");
    await expect(page).toHaveURL(/band=guest-appearances/);
    const url = page.url();
    const href = `/shows/${fixture.shows[4]}`;
    const { before, rowHeight } = await scrollToRow(page, href);
    expect(before).toBeGreaterThan(0);
    await openAndGoBack(page, href, before, rowHeight);
    expect(page.url()).toBe(url);
  });

  test("a list filtered by place keeps the filter and the place", async ({ page }) => {
    const fixture = await seedShowList();
    // The place filter lives in the address; the live form writes it with a replace, not a new step.
    await page.goto(`/shows?place=${encodeURIComponent(fixture.names.testville)}`);
    const url = page.url();
    const href = `/shows/${fixture.shows[5]}`;
    const { before, rowHeight } = await scrollToRow(page, href);
    expect(before).toBeGreaterThan(0);
    await openAndGoBack(page, href, before, rowHeight);
    expect(page.url()).toBe(url);
  });
});
