import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedShowList } from "../support/public-show-list-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Today's month and day in New York, as the home page takes it. */
function todayInNewYork(): { month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
  return { month: part("month"), day: part("day") };
}

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
// Other tests write shows too, so each test filters to its own invented place, names or year.
test.describe("public show list and period pages", () => {
  test("the list shows compact setlists, filters in the address and leaks nothing private", async ({ page, request }) => {
    const fixture = await seedShowList();
    const path = `/shows?place=${encodeURIComponent(fixture.names.testville)}`;

    const html = await (await request.get(path)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain(fixture.names.alpha);

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Shows" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/shows$/);
    await expect(page.getByRole("status")).toContainText("3 shows");
    await expect(page.getByRole("link", { name: fixture.names.testville })).toHaveAttribute("href", `/places/testville-${fixture.tag}`);
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: `March 1, ${fixture.year}` }) });
    await expect(card.getByRole("heading", { level: 3 }).getByRole("link")).toHaveAttribute("href", `/shows/${fixture.shows[2]}`);
    await expect(card.getByRole("link", { name: fixture.names.alpha })).toHaveAttribute("href", `/songs/${fixture.slugs.alpha}`);
    await expect(card.getByRole("link", { name: fixture.names.bandA })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    await expect(card).toContainText("runs into");
    await expect(card).toContainText(`Also a fragment of ${fixture.names.gamma}.`);
    await expect(page.getByRole("heading", { level: 2, name: String(fixture.year) }).getByRole("link")).toHaveAttribute("href", `/${fixture.year}`);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);

    // The form is a plain GET form: a song name and a band chip become part of the address.
    await page.getByLabel("Song", { exact: true }).fill(fixture.names.otherAlpha);
    await page.getByRole("button", { name: "Find shows" }).click();
    await expect(page).toHaveURL(/song=Other\+Alpha/);
    await expect(page.getByRole("status")).toContainText("2 shows");
    await page.getByRole("checkbox", { name: /Bands he sat in with \(1\)/ }).check();
    await page.getByRole("button", { name: "Find shows" }).click();
    await expect(page).toHaveURL(/band=sat-in/);
    await expect(page.getByRole("status")).toContainText("1 show");
    await expect(page.getByRole("heading", { level: 3, name: new RegExp(`May 20, ${fixture.year}`) })).toBeVisible();
  });

  test("a band or person finds member and guest shows; the extra shows come on request", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto(`/shows?who=${encodeURIComponent(fixture.names.jane)}`);
    await expect(page.getByRole("status")).toContainText("2 shows");
    await expect(page.getByRole("link", { name: fixture.names.jane })).toHaveAttribute("href", `/people/jane-member-${fixture.tag}`);
    await page.getByRole("checkbox", { name: /Also list the shows that do not count/ }).check();
    await page.getByRole("button", { name: "Find shows" }).click();
    await expect(page).toHaveURL(/all=1/);
    await expect(page.getByRole("status")).toContainText("3 shows");
    await expect(page.getByText("Canceled", { exact: true })).toBeVisible();
    await page.goto(`/shows?who=${encodeURIComponent(fixture.names.gus)}`);
    await expect(page.getByRole("status")).toContainText("1 show");
    await page.goto("/shows?song=no-song-has-this-name-at-all");
    await expect(page.getByText("No song in the archive has that title or name.")).toBeVisible();
  });

  test("a year page lists the year by month; addresses that are not a period are a 404", async ({ page, request }) => {
    const fixture = await seedShowList();
    const year = fixture.year;
    const html = await (await request.get(`/${year}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(`/${year}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Shows in ${year}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${year}$`));
    await expect(page.getByText(`The archive records 5 shows in ${year}.`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: `May ${year}` }).getByRole("link")).toHaveAttribute("href", `/${year}-05`);
    await expect(page.getByRole("link", { name: `‹ ${year - 1}` })).toHaveAttribute("href", `/${year - 1}`);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);

    await page.goto(`/${year}-05`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Shows in May ${year}`);
    await expect(page.getByText(`The archive records 2 shows in May ${year}.`)).toBeVisible();
    await page.goto(`/${year}-03--${year}-05`);
    await expect(page.getByText(`The archive records 3 shows in March ${year} to May ${year}.`)).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);

    // One address per period, and a typed date on the list goes to its page (A2.3).
    expect((await request.get(`/years/${year}`, { maxRedirects: 0 })).headers().location).toBe(`/${year}`);
    expect((await request.get(`/${year}--${year}`, { maxRedirects: 0 })).headers().location).toBe(`/${year}`);
    expect((await request.get(`/shows?date=${year}-05&place=&who=&song=`, { maxRedirects: 0 })).headers().location).toBe(`/${year}-05`);
    for (const bad of [`/${year}-13`, `/${year}--${year - 1}`, `/${year}-02-30`, "/12345"]) {
      expect((await request.get(bad)).status(), bad).toBe(404);
    }
  });

  test("the home page shows the shows on this day with the same card", async ({ page }) => {
    const fixture = await seedShowList({ on: todayInNewYork() });
    await page.goto("/");
    const section = page.getByRole("region", { name: /On this day/ });
    await expect(section.getByRole("link", { name: new RegExp(`, ${fixture.year}`) }).first()).toBeVisible();
    await expect(section.getByRole("link", { name: fixture.names.beta }).first()).toBeVisible();
    await expect(section.getByRole("link", { name: /on this day|shows on|The show on/ }).last()).toHaveAttribute("href", `/shows?on=${fixture.on}`);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the plain list is indexed and in the sitemap with the year pages", async ({ page, request, baseURL }) => {
    const fixture = await seedShowList();
    await page.goto("/shows");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    // The main menu has the list (on a phone the menu is closed, so the link is in the markup only).
    await expect(page.locator('header a[href="/shows"]').first()).toHaveText("Shows");
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/shows</loc>`);
    expect(xml).toContain(`<loc>${baseURL}/${fixture.year}</loc>`);
  });
});
