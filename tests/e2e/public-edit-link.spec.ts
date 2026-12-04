import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { seedPublicBands } from "../support/public-band-seed";

test.describe("the Edit link on a public page", () => {
  test("is not in the server HTML, and an admin sees it after load", async ({ page, request, context, baseURL }) => {
    const fixture = await seedPublicBands();
    const path = `/bands/${fixture.slugs.bandA}`;
    const [{ id }] = await query<{ id: number }>("SELECT id FROM bands WHERE slug = $1", [fixture.slugs.bandA]);

    // Signed out: the HTML has no admin address, and the browser shows no link.
    const html = await (await request.get(path)).text();
    expect(html).not.toContain(`/admin/bands/${id}`);
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.status() === 401) refused.push(response.url());
    });
    const viewerAsked = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/viewer");
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await viewerAsked;
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
    // Nothing on a public page answers 401 to a visitor (staging's password would be asked again).
    expect(refused).toEqual([]);
    // The role check answers a visitor with 200, never 401: behind staging's password a 401
    // makes the browser drop the password and ask again on the next page.
    const viewer = await request.get("/api/viewer");
    expect(viewer.status()).toBe(200);
    expect(await viewer.json()).toEqual({ role: null });

    // Signed in as admin: the same page shows the link to the band's editor.
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveAttribute("href", `/admin/bands/${id}`);
  });
});
