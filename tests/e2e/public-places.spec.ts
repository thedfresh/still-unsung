import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicPlaces } from "../support/public-place-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public place pages", () => {

  test("the place pages have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    for (const slug of [fixture.slugs.hall, fixture.slugs.city]) {
      await page.goto(`/places/${slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await checkPage(page, `/places/${slug}`);
    }
  });

  test("a town page lists its venues, and its shows in a table with the venue of each", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places/${fixture.slugs.city}`);
    const venues = page.getByRole("region", { name: "2 venues" });
    await expect(venues.getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeVisible();
    await expect(venues.getByRole("link", { name: fixture.names.club, exact: true })).toBeVisible();
    const table = page.getByRole("table", { name: `Shows at ${fixture.names.city}` });
    // A header and 7 shows: the 6 counted ones and the hall's studio date, listed and marked (item 189).
    await expect(table.getByRole("row")).toHaveCount(8);
    // The type reads as on a show card, with a capital (`cardKindWords`).
    await expect(table.getByText(`Studio ${fixture.tag}`, { exact: true })).toBeVisible();
    await expect(table.getByRole("columnheader", { name: "Venue" })).toBeAttached();
    await expect(table.getByRole("link", { name: "1978-05-01" })).toHaveAttribute("href", `/shows/${fixture.showSlugs.club}`);
    // A venue page has no venue column: every show is at the venue.
    await page.goto(`/places/${fixture.slugs.hall}`);
    await expect(page.getByRole("table").getByRole("columnheader", { name: "Venue" })).toHaveCount(0);
    // The other name is one line under the title, and no Names section (HSA-665); the cite line is on the page.
    await expect(page.getByText(`Called ${fixture.names.hallOld} in 1977`)).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Names?\b/ })).toHaveCount(0);
    await expect(page.getByTestId("cite-line")).toContainText(`/places/${fixture.slugs.hall}`);
    await page.goto(`/places/${fixture.slugs.club}`);
    await expect(page.getByRole("heading", { level: 1, name: fixture.names.club })).toBeVisible();
    await expect(page.getByText(/^(Also )?[Cc]alled /)).toHaveCount(0);
  });

  test("the place list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeVisible();
    await checkPage(page, `/places?q=${fixture.tag}`);
    await page.goto("/places");
    // One plain list (HSA-673): no "Browse by place" block; the country is a pill.
    await expect(page.getByRole("heading", { level: 2, name: "Browse by place" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Country", exact: true })).toBeVisible();
    await checkPage(page, "/places");
  });
});
