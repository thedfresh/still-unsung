import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PAGES = ["/", "/about", "/contact", "/credits"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("site pages", () => {
  for (const path of PAGES) {
    test(`${path} has one h1, no violations and no sideways scroll`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
      await noSidewaysScroll(page);
    });
  }

  test("the home page has a prominent newsletter form and a small one in the footer, with unique ids", async ({ page }) => {
    await page.goto("/");
    const ids = await page.evaluate(() => [...document.querySelectorAll("[id]")].map((element) => element.id));
    expect(new Set(ids).size).toBe(ids.length);
    const forms = page.locator("form[action*='buttondown.com']");
    await expect(forms).toHaveCount(2);
    const actions = await forms.evaluateAll((list) => list.map((form) => (form as HTMLFormElement).action));
    expect(new Set(actions).size).toBe(1);
    await expect(page.getByRole("main").getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("contentinfo").getByLabel("Email address")).toBeVisible();
  });

  test("the home page links into the archive and today's shows", async ({ page }) => {
    await page.goto("/");
    const browse = page.getByRole("navigation", { name: "Browse" }).or(page.locator("nav[aria-labelledby='browse-heading']"));
    for (const name of ["Shows", "Songs", "Places", "Bands", "People"]) {
      await expect(browse.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("heading", { level: 2, name: /^On this day/ })).toBeVisible();
  });

  test("the credits page states the license, the photo credit, how to cite and how to ask for removal", async ({ page }) => {
    await page.goto("/credits");
    const main = page.getByRole("main");
    await expect(main).toContainText("CC BY 4.0, except where noted");
    await expect(main).toContainText("David Saddler");
    await expect(main.getByRole("heading", { level: 2, name: "Citing the archive" })).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: "Ask for removal" })).toBeVisible();
  });

  test("every link in the menu and the footer opens a built page", async ({ page, request }, testInfo) => {
    await page.goto("/");
    if (testInfo.project.name === "phone") await page.getByRole("button", { name: "Menu" }).click();
    const hrefs = await page
      .locator("nav[aria-label='Main'] a, nav[aria-label='Footer'] a")
      .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).getAttribute("href")!));
    expect(hrefs).toEqual(expect.arrayContaining(["/shows", "/songs", "/places", "/bands", "/people", "/about", "/credits", "/contact"]));
    for (const href of new Set(hrefs)) {
      const response = await request.get(href.split("#")[0]);
      expect(response.status(), href).toBe(200);
    }
    expect(hrefs.some((href) => /^\/(hunter|blog|published-works|guides)/.test(href))).toBe(false);
  });

  test("the placeholder pages redirect home", async ({ request }) => {
    for (const path of ["/hunter", "/blog", "/published-works", "/guides/deep-dives", "/guides/researchers"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(302);
      expect(new URL(response.headers()["location"], "http://localhost").pathname, path).toBe("/");
    }
  });

  test("the sitemap lists the site pages", async ({ request, baseURL }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const path of ["/about", "/credits", "/contact"]) expect(xml).toContain(`${baseURL}${path}`);
  });

  test("the Admin link shows only for a signed-in admin", async ({ page, context, baseURL }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    await page.goto("/");
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Admin", exact: true })).toBeVisible();
  });
});
