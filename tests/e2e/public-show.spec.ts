import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/e2e";
import { seedPublicShow } from "../support/public-show-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("public show page", () => {
  test("renders the Show view and leaks nothing private, at every address", async ({ page, request }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);

    await expect(page.getByRole("heading", { level: 1 })).toContainText("November 14, 1980");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Test Radio");
    for (const name of ["Setlist", "Notes on the setlist", "Stage talk", "Show notes", "Who played", "Recordings", "Written about", "How to cite this page"]) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    // Fragments are in the Show view, with a footnote.
    await expect(page.getByText(fixture.workTitles.tease, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Test Archive/ })).toHaveAttribute("href", /^https:\/\/example\.test\/details\/test-/);
    await expect(page.getByRole("link", { name: "full sources ›" })).toHaveAttribute("href", `/shows/${fixture.slug}?view=sources`);
    await expect(page.getByRole("link", { name: "Show", exact: true })).toHaveAttribute("aria-current", "page");

    // The server HTML, with no JavaScript: everything public is there, nothing private is.
    for (const url of [`/shows/${fixture.slug}`, `/shows/${fixture.slug}?view=details`, `/shows/${fixture.slug}?view=sources`]) {
      const html = await (await request.get(url)).text();
      for (const text of fixture.visible) expect(html, `${url}: ${text}`).toContain(text);
      for (const secret of fixture.secret) expect(html, `${url}: ${secret}`).not.toContain(secret);
      expect(html).toContain("application/ld+json");
    }
  });

  test("every view carries a canonical link to the plain address; ?view=complete redirects to it", async ({ page, request, baseURL }) => {
    const fixture = await seedPublicShow();
    const plain = `${baseURL}/shows/${fixture.slug}`;
    for (const url of [`/shows/${fixture.slug}`, `/shows/${fixture.slug}?view=details`, `/shows/${fixture.slug}?view=sources`]) {
      await page.goto(url);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", plain);
    }
    const old = await request.get(`/shows/${fixture.slug}?view=complete`, { maxRedirects: 0 });
    expect(old.status()).toBe(301);
    expect(old.headers()["location"]).toMatch(new RegExp(`/shows/${fixture.slug}$`));
  });

  test("the sitemap lists only the plain address of a public show", async ({ request, baseURL }) => {
    const fixture = await seedPublicShow();
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${baseURL}/shows/${fixture.slug}</loc>`);
    expect(xml).not.toContain("?view=");
    for (const secret of fixture.secret) expect(xml, secret).not.toContain(secret);
  });

  test("an unknown slug is a real 404", async ({ request }) => {
    expect((await request.get("/shows/no-such-show-at-all")).status()).toBe(404);
  });

  test("has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the Details view shows every segment in order, passages by words, and the reading view", async ({ page, request }) => {
    const fixture = await seedPublicShow();
    const details = `/shows/${fixture.slug}?view=details`;

    // The server HTML, with no JavaScript: the Details records are there; nothing private is.
    const html = await (await request.get(details)).text();
    for (const text of fixture.detailsVisible) expect(html, text).toContain(text);
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    // The Show view never prints the words as heard, even when they are public.
    const plain = await (await request.get(`/shows/${fixture.slug}`)).text();
    expect(plain).not.toContain("Public stretch words");

    await page.goto(details);
    await expect(page.getByRole("link", { name: "Details" })).toHaveAttribute("aria-current", "page");
    const order = page.getByRole("region", { name: "Every segment in order" });
    await expect(order).toBeVisible();
    // No passage code, anywhere in the setlist.
    const text = await order.innerText();
    for (const code of fixture.passageCodes) expect(text).not.toMatch(new RegExp(`\\b${code}\\b`));
    // Stage talk sits in its place, with what it names; it is not repeated in its own section.
    await expect(order.getByText(/^Named Person /)).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Stage talk" })).toHaveCount(0);
    // The reading view of the improvised piece, with its note.
    const reading = page.getByRole("region", { name: /: the reading view$/ });
    await expect(reading).toContainText("Spoken");
    await expect(reading.getByRole("link", { name: "Note 1" })).toHaveAttribute("href", /#piece-\d+-note-1$/);
  });

  test("the Details view has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}?view=details`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("the Sources view gives each claim its footnote and the full source list, and no private excerpt", async ({ page, request }) => {
    const fixture = await seedPublicShow();
    const sources = `/shows/${fixture.slug}?view=sources`;

    // The server HTML, with no JavaScript: everything Details shows, plus the sources; nothing private.
    const html = await (await request.get(sources)).text();
    for (const text of [...fixture.detailsVisible, ...fixture.sourcesVisible]) expect(html, text).toContain(text);
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);
    // The other views do not show the sources.
    const plain = await (await request.get(`/shows/${fixture.slug}`)).text();
    expect(plain).not.toContain("Transcriber ");

    await page.goto(sources);
    await expect(page.getByRole("link", { name: "Sources" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 2, name: "The claims and where they come from" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Sources", exact: true })).toBeVisible();
    // The full list replaces the one-line summary.
    await expect(page.getByRole("link", { name: "full sources ›" })).toHaveCount(0);
    await expect(page.getByText(/taped by Test Taper /)).toBeVisible();
    // Every footnote marker leads to its note.
    const marker = page.getByRole("link", { name: "Source note 1", exact: true }).first();
    await expect(marker).toHaveAttribute("href", "#source-1");
    await expect(page.locator("#source-1")).toBeVisible();
  });

  test("the Sources view has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("keyboard pass: the view switch is reachable and opens Details", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    const details = page.getByRole("link", { name: "Details" });
    let reached = false;
    for (let i = 0; i < 20 && !reached; i += 1) {
      await page.keyboard.press("Tab");
      reached = await details.evaluate((el) => el === document.activeElement);
    }
    expect(reached).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/view=details$/);
    await expect(page.getByRole("link", { name: "Details" })).toHaveAttribute("aria-current", "page");
  });
});
