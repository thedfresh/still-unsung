import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedPublicPlaces } from "../support/public-place-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public place pages", () => {
  test("a venue's page shows its names in order, its shows and its chain, and leaks nothing private", async ({ page, request }) => {
    const fixture = await seedPublicPlaces();
    const path = `/places/${fixture.slugs.hall}`;

    // The server HTML, with no JavaScript: everything public is there, nothing private is.
    const html = await (await request.get(path)).text();
    for (const text of fixture.visible) expect(html, text).toContain(text);
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"MusicVenue"');
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fixture.names.hallNew);
    for (const name of ["About the place", "Names, in order", "Notes", "Shows", "Written about", "Elsewhere", "How to cite this page"]) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/The archive records 4 shows at it/)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
    const names = page.getByRole("region", { name: "Names, in order" });
    await expect(names.getByText(fixture.names.hallOld)).toBeVisible();
    await expect(names.getByText("Used at 2 shows, from January 1, 1977 to June 1, 1977.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: fixture.names.city })).toHaveAttribute("href", `/places/${fixture.slugs.city}`);
  });

  test("a town's page is a level of the tree: its venues with counts, and the shows inside", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places/${fixture.slugs.city}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fixture.names.city);
    const inside = page.getByRole("region", { name: `Inside ${fixture.names.city}` });
    // A count is a link to the list of shows; the private venue is not listed.
    await expect(inside.getByRole("link", { name: fixture.names.hallNew, exact: true })).toHaveAttribute("href", `/places/${fixture.slugs.hall}`);
    await expect(inside.getByRole("link", { name: /^4 shows/ })).toHaveAttribute("href", `/places/${fixture.slugs.hall}#shows-section`);
    await expect(inside.getByRole("link", { name: fixture.names.club, exact: true })).toBeVisible();
    await expect(page.getByText(/6 shows at .* and inside it/)).toBeVisible();
    // A show opens its page.
    const shows = page.getByRole("region", { name: "Shows" });
    await expect(shows.getByRole("link", { name: "January 1, 1984" })).toHaveAttribute("href", `/shows/${fixture.showSlugs.city}`);

    await page.goto(`/places/${fixture.slugs.country}`);
    await expect(page.getByText(/6 shows at .* and inside it/)).toBeVisible();
    await expect(page.getByRole("region", { name: new RegExp(`^Inside ${fixture.names.country}`) }).getByRole("link", { name: fixture.names.region, exact: true })).toHaveAttribute(
      "href",
      `/places/${fixture.slugs.region}`,
    );
  });

  test("the place pages have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    for (const slug of [fixture.slugs.hall, fixture.slugs.city]) {
      await page.goto(`/places/${slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
      await noSidewaysScroll(page);
    }
  });

  test("an unknown or private place is a real 404", async ({ request }) => {
    const fixture = await seedPublicPlaces();
    expect((await request.get("/places/no-such-place-at-all")).status()).toBe(404);
    expect((await request.get(`/places/${fixture.slugs.hidden}`)).status()).toBe(404);
  });

  test("the place list searches and sorts in the address, with the top of the tree above it", async ({ page, request }) => {
    const fixture = await seedPublicPlaces();
    const html = await (await request.get(`/places?q=${fixture.tag}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto("/places");
    await expect(page.getByRole("heading", { level: 1, name: "Places" })).toBeVisible();
    await expect(page.getByRole("link", { name: fixture.names.country, exact: true })).toHaveAttribute("href", `/places/${fixture.slugs.country}`);

    await page.goto(`/places?q=${fixture.tag}&sort=shows`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items.first()).toContainText(fixture.names.hallNew);
    await expect(items.first()).toContainText(fixture.names.city);
    await expect(items.first()).toContainText(fixture.names.region);
    await expect(items.first().getByRole("link", { name: /^4 shows/ })).toHaveAttribute("href", `/places/${fixture.slugs.hall}#shows-section`);

    // The form is a plain GET form: the search becomes part of the address.
    await page.getByLabel("Search venues, towns and regions").fill(`basement club ${fixture.tag}`);
    await page.getByRole("button", { name: "Show places" }).click();
    await expect(page).toHaveURL(/q=basement/);
    await expect(page.getByRole("link", { name: fixture.names.club, exact: true })).toHaveAttribute("href", `/places/${fixture.slugs.club}`);
    await expect(page.getByRole("link", { name: fixture.names.hallNew, exact: true })).toHaveCount(0);
  });

  test("the place list has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places?q=${fixture.tag}`);
    await expect(page.getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
    await page.goto("/places");
    await expect(page.getByRole("heading", { level: 2, name: "Browse by place" })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the show page links its place to the place page; the sitemap lists the places", async ({ page, request, baseURL }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/shows/${fixture.showSlugs.hallOld1}`);
    await expect(page.getByRole("heading", { level: 1 }).getByRole("link", { name: fixture.names.hallOld })).toHaveAttribute("href", `/places/${fixture.slugs.hall}`);

    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/places</loc>`);
    for (const slug of [fixture.slugs.country, fixture.slugs.region, fixture.slugs.city, fixture.slugs.hall]) expect(xml).toContain(`<loc>${baseURL}/places/${slug}</loc>`);
    expect(xml).not.toContain(fixture.slugs.hidden);
  });
});
