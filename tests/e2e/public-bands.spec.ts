import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedPublicBands } from "../support/public-band-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("public band and people pages", () => {
  test("a band's page shows its members, shows and songs, and leaks nothing private", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const path = `/bands/${fixture.slugs.bandA}`;

    // The server HTML, with no JavaScript: everything public is there, nothing private is.
    const html = await (await request.get(path)).text();
    for (const text of fixture.visible) expect(html, text).toContain(text);
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).toContain('"@type":"MusicGroup"');
    expect(html).toContain('"@type":"BreadcrumbList"');

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fixture.names.bandA);
    for (const name of ["About the band", "Members", `Written for ${fixture.names.bandA}`, "Notes", "Shows", "Written about", "Elsewhere", "How to cite this page"]) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/The archive records 5 shows by the band/)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
    const members = page.getByRole("region", { name: "Members" });
    await expect(members.getByRole("link", { name: fixture.names.jane })).toHaveAttribute("href", `/people/${fixture.slugs.jane}`);
    await expect(members.getByText(/1977 to 1978/)).toBeVisible();
    const shows = page.getByRole("region", { name: "Shows" });
    await expect(shows.getByRole("link", { name: "March 1, 1977" })).toHaveAttribute("href", `/shows/${fixture.showSlugs.first}`);
    await expect(page.getByRole("region", { name: `Written for ${fixture.names.bandA}` }).getByRole("link", { name: fixture.names.song })).toHaveAttribute(
      "href",
      `/songs/${fixture.slugs.song}`,
    );
  });

  test("a person's page shows bands, shows with the part played, songs sung and credits; no email", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const path = `/people/${fixture.slugs.jane}`;

    const html = await (await request.get(path)).text();
    expect(html).toContain('"@type":"Person"');
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    expect(html).not.toContain("@example.test");

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fixture.names.jane);
    for (const name of ["About this person", "Bands", "Sang", "Credits", "Notes", "Shows"]) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/2 shows: 2 as a member of a band, 0 as a guest/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Bands" }).getByRole("link", { name: fixture.names.bandA })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    await expect(page.getByRole("region", { name: "Sang" }).getByRole("link", { name: fixture.names.song })).toHaveAttribute("href", `/songs/${fixture.slugs.song}`);
    await expect(page.getByRole("region", { name: "Shows" }).getByText(/member · .* · guitar .* · sang/).first()).toBeVisible();
  });

  test("the band and people pages have no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicBands();
    for (const path of [`/bands/${fixture.slugs.bandA}`, `/people/${fixture.slugs.jane}`, `/people/${fixture.slugs.gus}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
      await noSidewaysScroll(page);
    }
  });

  test("an unknown or private band or person is a real 404", async ({ request }) => {
    const fixture = await seedPublicBands();
    expect((await request.get("/bands/no-such-band-at-all")).status()).toBe(404);
    expect((await request.get(`/bands/${fixture.slugs.hiddenBand}`)).status()).toBe(404);
    expect((await request.get("/people/no-such-person-at-all")).status()).toBe(404);
    expect((await request.get(`/people/${fixture.slugs.hiddenPerson}`)).status()).toBe(404);
  });

  test("the band list has Hunter's own bands and the bands he sat in with, with counts", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const html = await (await request.get("/bands")).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto("/bands");
    await expect(page.getByRole("heading", { level: 1, name: "Bands" })).toBeVisible();
    const own = page.getByRole("region", { name: "Hunter's own bands" });
    await expect(own.getByRole("link", { name: fixture.names.bandA, exact: true })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    const row = own.getByRole("listitem").filter({ hasText: fixture.names.bandA });
    await expect(row.getByRole("link", { name: /^5 shows/ })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}#shows-section`);
    const sitIn = page.getByRole("region", { name: "Bands he sat in with" });
    await expect(sitIn.getByRole("link", { name: fixture.names.bandB, exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the people list searches and sorts in the address, and has no WCAG violations", async ({ page, request }) => {
    const fixture = await seedPublicBands();
    const html = await (await request.get(`/people?q=${fixture.tag}`)).text();
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto(`/people?q=${fixture.tag}&sort=shows`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items.first()).toContainText(fixture.names.jane);
    await expect(items.first()).toContainText(`guitar ${fixture.tag}`);
    await expect(items.first().getByRole("link", { name: fixture.names.bandA, exact: true })).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    await expect(items.first().getByRole("link", { name: /^2 shows/ })).toHaveAttribute("href", `/people/${fixture.slugs.jane}#shows-section`);
    await expect(page.getByRole("link", { name: fixture.names.tim, exact: true })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);

    // The form is a plain GET form: the search and the group become part of the address.
    await page.getByLabel("Show", { exact: true }).selectOption("all");
    await page.getByRole("button", { name: "Show people" }).click();
    await expect(page).toHaveURL(/who=all/);
    await expect(page.getByRole("link", { name: fixture.names.tim, exact: true })).toHaveAttribute("href", `/people/${fixture.slugs.tim}`);
  });

  test("the show page links its band and its lineup; the sitemap lists the pages", async ({ page, request, baseURL }) => {
    const fixture = await seedPublicBands();
    await page.goto(`/shows/${fixture.showSlugs.guest}`);
    await expect(page.getByRole("link", { name: fixture.names.bandA, exact: true }).first()).toHaveAttribute("href", `/bands/${fixture.slugs.bandA}`);
    await expect(page.getByRole("region", { name: "Who played" }).getByRole("link", { name: fixture.names.gus })).toHaveAttribute("href", `/people/${fixture.slugs.gus}`);

    const xml = await (await request.get("/sitemap.xml")).text();
    for (const path of ["/bands", "/people", `/bands/${fixture.slugs.bandA}`, `/people/${fixture.slugs.jane}`]) expect(xml).toContain(`<loc>${baseURL}${path}</loc>`);
    expect(xml).not.toContain(fixture.slugs.hiddenBand);
    expect(xml).not.toContain(fixture.slugs.hiddenPerson);
  });
});
