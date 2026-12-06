import { todayMonthDay } from "@/lib/shows/show-list";
import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";

// The homepage (HSA-387). Each test runs at phone, tablet and desktop widths (the projects in
// playwright.config.ts); `checkPage` adds 1440 px and 390 px. Other tests write shows too, so a
// test reads only its own invented names. No browser test creates a show through a saved change,
// so Recently added has no show here.
test.describe("the homepage", () => {
  test("the wordmark, one search box and the photo with alt text; On this day lists today's show; no Recently added", async ({ page }) => {
    const fixture = await seedShowList({ on: todayMonthDay() });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "The Robert Hunter Performance Archive" })).toBeVisible();
    const box = page.getByRole("search", { name: "Search the archive" }).getByRole("searchbox", { name: "Search the archive" });
    await expect(box).toBeVisible();
    const photo = page.getByRole("figure").getByRole("img");
    await expect(photo).toHaveAttribute("alt", /^Robert Hunter on stage with an acoustic guitar/);

    const today = page.getByRole("region", { name: /^On this day: / });
    await expect(today.getByRole("link", { name: new RegExp(`^${fixture.year}-${fixture.on}\\b`) })).toHaveAttribute("href", `/shows/${fixture.shows[3]}`);

    await expect(page.getByRole("heading", { name: "Recently added" })).toHaveCount(0);

    const bands = page.getByRole("region", { name: "Browse by band" });
    await expect(bands.getByRole("link")).toHaveCount(6);
    await expect(bands.getByRole("link", { name: /^Dinosaurs/ })).toHaveAttribute("href", "/shows?band=dinosaurs");
    const years = page.getByRole("region", { name: "Browse by year" }).getByRole("navigation", { name: "Years with shows" });
    await expect(years.getByRole("link", { name: new RegExp(`^${fixture.year}\\b`) })).toHaveAttribute("href", `/shows/${fixture.year}`);
    await expect(years.locator("[aria-current]")).toHaveCount(0);
    const sections = page.getByRole("region", { name: "Browse by section" });
    for (const name of ["Songs", "People", "Places"]) await expect(sections.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  });

  test("axe passes and nothing scrolls sideways at both widths", async ({ page }) => {
    await seedShowList({ on: todayMonthDay() });
    await checkPage(page, "/");
  });
});
