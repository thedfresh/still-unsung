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

  test("a town page has a Venue button that lists its venues, over its list of dates with the venue of each show", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places/${fixture.slugs.city}`);
    // The block of venue links is gone (HSA-676): the Venue button lists them, with the focus in its search box.
    await expect(page.getByRole("region", { name: /^\d+ venues?$/ })).toHaveCount(0);
    await page.getByRole("search", { name: "Find shows" }).getByRole("button", { name: "Venue", exact: true }).click();
    const search = page.getByPlaceholder(/^Search \d+ venues?$/);
    await expect(search).toBeFocused();
    await expect(page.getByRole("option", { name: new RegExp(fixture.names.club) })).toBeVisible();
    await expect(page.getByRole("option", { name: new RegExp(fixture.names.hallNew) })).toBeVisible();
    await search.fill(fixture.names.club);
    await expect(page.getByRole("option", { name: new RegExp(fixture.names.hallNew) })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // The list of dates: 7 shows, the 6 counted ones and the hall's studio date, listed and marked (item 189).
    const shows = page.locator("#shows-section");
    await expect(shows.locator("[data-show-card]")).toHaveCount(7);
    // The type reads as on a show card, with a capital (`cardKindWords`).
    await expect(shows.getByText(new RegExp(`Studio ${fixture.tag}$`)).first()).toBeVisible();
    await expect(shows.getByRole("link", { name: /^1978-05-01/ })).toHaveAttribute("href", `/shows/${fixture.showSlugs.club}`);
    // A venue page has no filter bar.
    await page.goto(`/places/${fixture.slugs.hall}`);
    await expect(page.getByRole("search", { name: "Find shows" })).toHaveCount(0);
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
