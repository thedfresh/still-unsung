import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedUser, uniqueEmail } from "../support/auth-fixtures";
import { checkPage } from "../support/public-page";
import { addShow, freeDate } from "../support/show-builder";

// Recent updates (HSA-655) in the browser: the page at phone, tablet and desktop widths, and both
// filters with a keyboard and with no script. Invented data; the rows are written directly, as a
// save would store them (HSA-652).

/** A public show with one stored setlist correction yesterday, and its line. */
async function seedCorrection(): Promise<{ slug: string; line: string }> {
  const tag = randomBytes(4).toString("hex");
  const date = await freeDate();
  const slug = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}-updates-${tag}`;
  const showId = await addShow({ slug, ...date });
  const userId = await seedUser(uniqueEmail(`updates-${tag}`), "ADMIN");
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO changesets ("userId", path, status, "ownKnowledge", summary, "appliedAt") VALUES ($1, 'ADMIN', 'APPLIED', true, 'Invented change', $2) RETURNING id`,
    [userId, yesterday],
  );
  const line = `Added “Invented Tune ${tag}” to First set`;
  await query(`INSERT INTO recent_updates ("changesetId", kind, "changedAt", "firstShowId", "showId", line) VALUES ($1, 'SETLIST_CORRECTION', $2, $3, $3, $4)`, [id, yesterday, showId, line]);
  return { slug, line };
}

test.describe("Recent updates", () => {
  test("has one h1, no violations and no sideways scroll, in every view", async ({ page }) => {
    await seedCorrection();
    for (const path of ["/updates", "/updates?type=setlist-corrections&days=90", "/updates?type=sources"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recent updates");
      await checkPage(page, path);
    }
  });

  test("the filters work with a keyboard, and the show links to its page", async ({ page }) => {
    const { slug, line } = await seedCorrection();
    await page.goto("/updates");
    const filters = page.getByRole("navigation", { name: "Filters" });
    await filters.getByRole("link", { name: "Setlist corrections" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/updates\?type=setlist-corrections$/);
    await expect(filters.getByRole("link", { name: "Setlist corrections" })).toHaveAttribute("aria-current", "page");
    await filters.getByRole("link", { name: "Last 30 days" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/updates\?type=setlist-corrections&days=30$/);
    await expect(page.getByText(line)).toBeVisible();
    await expect(page.locator(`a[href="/shows/${slug}"]`)).toBeVisible();
  });

  // With JavaScript off, Next.js leaves the streamed body in the HTML but hidden (see seo.spec.ts),
  // so this test reads the document and follows the filter's address. The plain server draws it
  // shown: `tests/db/plain-updates-page.test.ts`.
  test("the filters work with no script", async ({ browser, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "One width is enough for the links.");
    const { line } = await seedCorrection();
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("/updates?type=sources");
    await expect(page.locator("body")).toContainText("No source changes in the last 7 days.");
    const everything = page.locator('nav[aria-label="Filters"] a', { hasText: "Everything" });
    const href = await everything.getAttribute("href");
    expect(href).toBe("/updates");
    await page.goto(href!);
    await expect(page.locator("body")).toContainText(line);
    await context.close();
  });
});
