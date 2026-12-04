import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { seedShowForReview } from "../support/show-review-seed";

// HSA-324: one address per record. The editor is at `/admin/<kind>/<id>`; the old `/edit`
// address answers with one permanent redirect to it. Invented data only.

const KINDS = ["works", "people", "bands", "places", "sources", "shows"];

test.describe("the address of a record's editor", () => {
  test("the old /edit address redirects permanently to the bare address, for every kind", async ({ request }) => {
    for (const kind of KINDS) {
      const response = await request.get(`/admin/${kind}/42/edit`, { maxRedirects: 0 });
      expect(response.status(), kind).toBe(308);
      expect(new URL(response.headers()["location"], "http://localhost").pathname, kind).toBe(`/admin/${kind}/42`);
    }
  });

  test("the show editor loads at the bare address, and an unknown ID is a 404", async ({ page, context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    const seeded = await seedShowForReview();
    await page.goto(`/admin/shows/${seeded.showId}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Edit");
    await expect(page.getByRole("button", { name: "Review and save" })).toBeVisible();
    await page.goto(`/admin/shows/${seeded.showId}/edit`);
    await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.showId}$`));
    const response = await page.goto("/admin/shows/999999999");
    expect(response?.status()).toBe(404);
  });
});
