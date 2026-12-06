import { expect, test } from "../support/e2e";
import { expectCleanHere } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("search (HSA-303)", () => {

  test("the search page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedShowList();
    for (const path of ["/search", `/search?q=${encodeURIComponent(fixture.names.alpha)}`, `/search?q=${fixture.year}-08-01`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
      await expectCleanHere(page);
    }
  });

  test("the header box suggests as you type, Escape closes the list, and Enter opens the results page (HSA-380)", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto("/");
    const box = page.getByRole("banner").getByRole("searchbox", { name: "Search the archive" });
    await expect(box).toBeVisible();
    await expect(box).toHaveAttribute("placeholder", "Search dates (YYYY-MM-DD), venues, bands, songs or people…");

    // A name: the song's own page is a suggestion.
    await box.fill(fixture.names.alpha);
    const suggestions = page.getByRole("list", { name: "Suggestions" });
    await expect(suggestions.locator(`a[href="/songs/${fixture.slugs.alpha}"]`).first()).toBeVisible();
    await box.press("Escape");
    await expect(suggestions).toHaveCount(0);

    // A date: the day's list, with no query.
    await box.fill(`${fixture.year}-${fixture.on}`);
    await expect(suggestions.locator(`a[href="/shows/${fixture.year}-${fixture.on}"]`)).toBeVisible();

    // Enter submits the plain form to the results page.
    await box.fill(fixture.names.alpha);
    await box.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("q")).toBe(fixture.names.alpha);
  });

  test("a suggestion opens when the box loses focus without a target, as a tap does in Safari (HSA-405)", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto("/");
    const box = page.getByRole("banner").getByRole("searchbox", { name: "Search the archive" });
    await box.fill(fixture.names.alpha);
    const suggestions = page.getByRole("list", { name: "Suggestions" });
    const link = suggestions.locator(`a[href="/songs/${fixture.slugs.alpha}"]`).first();
    await expect(link).toBeVisible();
    // Safari's tap on a link blurs the box with no related target; the list must stay open.
    await box.evaluate((input) => input.blur());
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/songs/${fixture.slugs.alpha}$`));

    // A press outside the box still closes the list.
    await page.goto("/");
    await box.fill(fixture.names.alpha);
    await expect(link).toBeVisible();
    await page.getByRole("main").click({ position: { x: 5, y: 5 } });
    await expect(suggestions).toHaveCount(0);
  });
});
