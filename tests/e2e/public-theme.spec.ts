import type { Locator } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { expectAccessibleAndFits } from "../support/page-checks";
import { seedPublicShow } from "../support/public-show-seed";

// HSA-377: the heading serif is self-hosted, and content stays in the sans, at 1440 px and 390 px.
const WIDTHS = [1440, 390];

/** The element's text is in the page body's font: the sans. */
async function expectSans(element: Locator): Promise<void> {
  await expect(element).toBeVisible();
  const fonts = await element.evaluate((node) => [getComputedStyle(node).fontFamily, getComputedStyle(document.body).fontFamily]);
  expect(fonts[0]).toBe(fonts[1]);
}

test.describe("public theme", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests set their own widths: 1440 px and 390 px.");
  });

  for (const width of WIDTHS) {
    test(`loads the heading serif from the app's own origin at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const fonts: string[] = [];
      page.on("request", (request) => {
        if (request.resourceType() === "font" || /\.(woff2?|ttf|otf)(\?|$)/.test(request.url())) fonts.push(request.url());
      });
      await page.goto("/");
      const loaded = await page.evaluate(async () => {
        // The first family is the serif; the second is Next.js's size-matched local fallback.
        const family = getComputedStyle(document.documentElement).getPropertyValue("--font-source-serif").split(",")[0];
        return (await document.fonts.load(`600 16px ${family}`)).length;
      });
      expect(loaded).toBeGreaterThan(0);
      const origin = new URL(page.url()).origin;
      expect(fonts.length).toBeGreaterThan(0);
      expect(fonts.some((url) => /source_serif_4[^/]*\.woff2/.test(new URL(url).pathname))).toBe(true);
      expect(fonts.filter((url) => new URL(url).origin !== origin)).toEqual([]);
      await expectAccessibleAndFits(page);
    });

    test(`stage talk and words as heard are in the sans at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const fixture = await seedPublicShow();
      await page.goto(`/shows/${fixture.slug}`);
      // The old serif was on the inner words span, so check that span, not the list item.
      await expectSans(page.locator("#stage-talk ~ ol li span").filter({ hasText: fixture.talkWords }));
      await expectAccessibleAndFits(page);

      await page.goto(`/shows/${fixture.slug}?view=details`);
      const words = fixture.detailsVisible.find((text) => text.startsWith("Public stretch words"));
      expect(words).toBeDefined();
      await expectSans(page.getByText(words!).first());
      await expectAccessibleAndFits(page);
    });
  }
});
