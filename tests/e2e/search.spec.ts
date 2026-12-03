import { expect, test } from "../support/e2e";
import { expectAccessibleAndFits } from "../support/page-checks";
import { seedShowList } from "../support/public-show-list-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("search (HSA-303)", () => {

  test("the search page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedShowList();
    for (const path of ["/search", `/search?q=${encodeURIComponent(fixture.names.alpha)}`, `/search?q=${fixture.year}-08-01`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
      await expectAccessibleAndFits(page);
    }
  });
});
