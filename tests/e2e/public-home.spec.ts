import { todayMonthDay } from "@/lib/shows/show-list";
import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";

// The homepage (HSA-387; the hero and the year bars, HSA-390). Each test runs at phone, tablet and desktop widths (the projects in
// playwright.config.ts); `checkPage` adds 1440 px and 390 px. Other tests write shows too, so a
// test reads only its own invented names. Shows seeded straight into the database are not "added"
// through a saved change, so Recently added never lists this test's shows (another test's new
// show, HSA-347, may be listed there).
test.describe("the homepage", () => {
  test("the wordmark, one search box and the photo with alt text; On this day lists today's show; seeded shows are not Recently added", async ({ page }) => {
    const fixture = await seedShowList({ on: todayMonthDay() });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "The Robert Hunter Performance Archive" })).toBeVisible();
    const box = page.getByRole("search", { name: "Search the archive" }).getByRole("combobox", { name: "Search the archive" });
    await expect(box).toBeVisible();
    const photo = page.getByRole("figure").getByRole("img");
    await expect(photo).toHaveAttribute("alt", /^Robert Hunter on stage with an acoustic guitar/);

    const today = page.getByRole("region", { name: /^On this day: / });
    await expect(today.getByRole("link", { name: new RegExp(`^${fixture.year}-${fixture.on}\\b`) })).toHaveAttribute("href", `/shows/${fixture.shows[3]}`);

    await expect(page.getByRole("region", { name: "Recently added" }).locator(`a[href="/shows/${fixture.shows[3]}"]`)).toHaveCount(0);

    await expect(page.getByRole("region", { name: "Browse by band" })).toHaveCount(0);
    const pills = page.getByRole("search", { name: "Find shows" });
    await expect(pills.getByRole("button", { name: /^Band/ })).toBeVisible();
    await pills.getByRole("button", { name: "Has a recording" }).click();
    await expect(page).toHaveURL(/\/shows\?rec=/);
    await page.goBack();
    const years = page.getByRole("region", { name: "Browse by year" }).getByRole("navigation", { name: "Years with shows" });
    await expect(years.getByRole("link", { name: new RegExp(`^${fixture.year}\\b`) })).toHaveAttribute("href", `/shows/${fixture.year}`);
    await expect(years.locator("[aria-current]")).toHaveCount(0);
    const sections = page.getByRole("region", { name: "Browse by section" });
    for (const name of ["Songs", "People", "Places"]) await expect(sections.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  });

  test("at 1440 px the hero's text column and photo are about as high as each other; on a phone the photo follows the text", async ({ page }) => {
    // Not on today's date: On this day shows at most 10 cards, and the first test needs its own among them.
    await seedShowList();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const hero = page.getByRole("region", { name: "Welcome" });
    await expect(hero.getByRole("link", { name: "get in touch" })).toHaveAttribute("href", "/contact");
    await expect(hero.getByRole("button", { name: "Search" })).toBeVisible();
    const text = (await hero.locator("[data-hero-text]").boundingBox())!;
    const photo = (await hero.getByRole("figure").getByRole("img").boundingBox())!;
    expect(Math.abs(text.height - photo.height) / Math.max(text.height, photo.height)).toBeLessThanOrEqual(0.15);
    expect(photo.x).toBeGreaterThan(text.x + text.width);

    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/");
    const phoneText = (await hero.locator("[data-hero-text]").boundingBox())!;
    const phonePhoto = (await hero.getByRole("figure").getByRole("img").boundingBox())!;
    expect(phonePhoto.y).toBeGreaterThanOrEqual(phoneText.y + phoneText.height);
    expect(phonePhoto.height).toBeGreaterThan(200);
  });

  test("Browse by year draws a bar per year; each year is a link named with its count", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto("/");
    const section = page.getByRole("region", { name: "Browse by year" });
    const years = section.getByRole("navigation", { name: "Years with shows" });
    // The fixture has five counted shows in its year (the canceled and the private show do not count).
    const link = years.getByRole("link", { name: `${fixture.year}, 5 shows` });
    await expect(link).toHaveAttribute("href", `/shows/${fixture.year}`);
    // The bar is hidden from screen readers and has a height.
    const bar = link.locator('[aria-hidden="true"] > span');
    expect((await bar.boundingBox())!.height).toBeGreaterThan(0);
    await expect(section.getByText(/^\d+ shows? in \d+ years?; each bar is the number of shows that year\. The counts are provisional\.$/)).toBeVisible();
  });

  test("axe passes and nothing scrolls sideways at both widths", async ({ page }) => {
    await seedShowList({ on: todayMonthDay() });
    await checkPage(page, "/");
  });
});
