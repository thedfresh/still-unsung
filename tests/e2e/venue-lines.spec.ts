import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { addRegionAboveTestville, seedShowList } from "../support/public-show-list-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// The widths of the design review (HSA-377): a wide desktop and a small phone.
const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

// The town on every show line (HSA-379). The test sets both widths itself, so it runs in one project.
test.describe("venue lines", () => {
  test("a year list and a song page show the venue, the town and the region", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The test sets the 1440 and 390 px widths itself.");
    const fixture = await seedShowList();
    await addRegionAboveTestville(fixture);
    const line = `${fixture.names.hall}, ${fixture.names.testville}, TS`;
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      for (const path of [`/shows/${fixture.year}`, `/songs/${fixture.slugs.alpha}`]) {
        await page.goto(path);
        await expect(page.getByText(line).first(), `${path} at ${size.width}`).toBeVisible();
        // The venue and the town are separate links.
        await expect(page.getByRole("link", { name: fixture.names.testville, exact: true }).first()).toHaveAttribute("href", `/places/testville-${fixture.tag}`);
        expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations, `${path} at ${size.width}`).toEqual([]);
        await noSidewaysScroll(page);
      }
    }
  });
});
