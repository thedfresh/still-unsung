import { expect, test, type Page } from "@playwright/test";

// Read-only checks of a deployed site, run after each deploy. A failure switches the site back
// to the release before. The tests know no record: each one follows the first link of its kind.

/** Open `path`; it answers 200 and has one h1. */
async function opens(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  expect(response?.status(), path).toBe(200);
  await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
}

/** The first link on the open page whose address matches `pattern`. A list can arrive after the heading, so this waits. */
async function firstLink(page: Page, pattern: RegExp): Promise<string> {
  let found: string | undefined;
  await expect
    .poll(async () => {
      const hrefs = await page.locator("main a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
      found = hrefs.find((href) => pattern.test(href));
      return found;
    }, { message: `a link like ${pattern} on ${page.url()}`, timeout: 15_000 })
    .toBeTruthy();
  return found as string;
}

test("the health check answers, with the database", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: "ok", checks: { database: "ok" } });
});

test("the home page opens", async ({ page }) => {
  await opens(page, "/");
});

test("the show list, a year and a show open", async ({ page }) => {
  await opens(page, "/shows");
  await opens(page, await firstLink(page, /^\/shows\/\d{4}$/));
  await opens(page, await firstLink(page, /^\/shows\/\d{4}-[0-9x]{2}-[0-9x]{2}/));
});

test("the song list and a song open", async ({ page }) => {
  await opens(page, "/songs");
  await opens(page, await firstLink(page, /^\/songs\/[^/?#]+$/));
});

test("the place list and a place open", async ({ page }) => {
  await opens(page, "/places");
  await opens(page, await firstLink(page, /^\/places\/[^/?#]+$/));
});

test("the band list and a band open", async ({ page }) => {
  await opens(page, "/bands");
  await opens(page, await firstLink(page, /^\/bands\/[^/?#]+$/));
});

test("the admin asks for sign-in", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in/);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("an agent address refuses a request with no token", async ({ request }) => {
  const response = await request.get("/api/v1/me");
  expect(response.status()).toBe(401);
});
