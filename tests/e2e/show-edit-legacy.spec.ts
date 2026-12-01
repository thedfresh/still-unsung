import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { seedSignedInUser, query } from "../support/auth-fixtures";
import { seedPublicShow } from "../support/public-show-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function signIn(context: import("@playwright/test").BrowserContext, baseURL: string) {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL }]);
}

test("the show editor shows the old-site data read-only, and no public page shows it", async ({ page, context, baseURL, request }) => {
  await signIn(context, baseURL!);
  const fixture = await seedPublicShow();
  const raw = "Legacy raw Alpha > Legacy Gap Rap > Legacy Alpha";
  await query(`UPDATE shows SET "legacyData" = $2::jsonb WHERE id = $1`, [
    fixture.showId,
    JSON.stringify({
      contributors: [{ name: "Legacy Contributor", description: "Provided the tape" }],
      rawData: raw,
      privateNotes: "Legacy private remark",
      billing: "Legacy Billing Text",
    }),
  ]);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/admin/shows/${fixture.showId}/edit`);
  const panel = page.getByRole("complementary", { name: "Old site data" });
  await expect(panel).toBeVisible();
  for (const label of ["Contributor credits", "Raw entry", "Old private notes", "Original billing text"]) {
    await expect(panel.getByRole("heading", { level: 3, name: label })).toBeVisible();
  }
  await expect(panel.getByText(raw, { exact: true })).toBeVisible();
  await expect(panel.getByText("Legacy Contributor: Provided the tape")).toBeVisible();
  // Read-only: no field and no button in the panel.
  await expect(panel.locator("input, textarea, select, button")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

  // On a wide screen the panel sits beside the setlist.
  const box = await panel.boundingBox();
  const sets = await page.locator("h2#sets").boundingBox();
  if (sets && box) expect(box.x).toBeGreaterThan(sets.x);

  // No public page and no raw response shows it.
  for (const url of [`/shows/${fixture.slug}`, `/shows/${fixture.slug}?view=details`, `/shows/${fixture.slug}?view=sources`]) {
    const html = await (await request.get(url)).text();
    for (const text of [raw, "Legacy Contributor", "Legacy private remark", "Legacy Billing Text"]) expect(html, text).not.toContain(text);
  }
});

test("a show with no old-site data has no old-site box", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL!);
  const fixture = await seedPublicShow();
  await query(`UPDATE shows SET "legacyData" = NULL WHERE id = $1`, [fixture.showId]);
  await page.goto(`/admin/shows/${fixture.showId}/edit`);
  await expect(page.locator("h2#sets")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Old site data" })).toHaveCount(0);
  await expect(page.getByText("Read-only. Private")).toHaveCount(0);
});
