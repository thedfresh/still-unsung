import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "../support/e2e";
import { EMAIL_COOKIE, UNVERIFIED_COOKIE } from "../support/fake-google";
import { seedUser, uniqueEmail } from "../support/auth-fixtures";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];



async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("signed out", () => {
  test("the sign-in page offers Google and a passkey, and passes axe", async ({ page }) => {
    await page.goto("/admin/sign-in");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
    await noSidewaysScroll(page);
  });

  test("every response has the security headers", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["referrer-policy"]).toBeTruthy();
    expect(res.headers()["strict-transport-security"]).toContain("max-age=");
    expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  });
});

test.describe("Google sign-in (Google is a fake)", () => {
  async function chooseGoogleUser(context: BrowserContext, email: string, unverified = false) {
    await context.addCookies([
      { name: EMAIL_COOKIE, value: encodeURIComponent(email), domain: "localhost", path: "/" },
      { name: UNVERIFIED_COOKIE, value: unverified ? "1" : "0", domain: "localhost", path: "/" },
    ]);
  }

  test("a user an admin added signs in", async ({ page, context }) => {
    const email = uniqueEmail("google-known");
    await seedUser(email, "ADMIN");
    await chooseGoogleUser(context, email);
    await page.goto("/admin/sign-in");
    await page.getByRole("button", { name: "Sign in with Google" }).click();
    await expect(page).toHaveURL(/\/admin\/shows$/);
    // Who is signed in is in the top bar's menu (HSA-526).
    await page.getByRole("button", { name: /^Settings and Changes/ }).click();
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  });
});
