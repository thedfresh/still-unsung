import { randomBytes } from "node:crypto";
import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { addShow } from "../support/show-builder";

// Opening the Shows index loads no show: a show loads only when its row is tapped. (Next.js by
// default loads the page of every link in view, so the tapped show waited behind them all.)
// Invented data only.

test("the Shows index loads no show until its date is clicked, and the loading bar shows while it loads", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const id = await addShow({ slug: `1891-03-04-${randomBytes(4).toString("hex")}`, year: 1891, month: 3, day: 4 });
  const loads: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (/^\/admin\/shows\/\d+$/.test(pathname)) loads.push(pathname);
  });

  await page.goto("/admin/shows?q=1891-03-04");
  const link = page.locator(`#row-${id}`).getByRole("link");
  await expect(link).toBeVisible();
  await link.hover();
  await page.waitForLoadState("networkidle");
  expect(loads).toEqual([]);

  // Hold the show's answer, so the wait can be seen.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/admin/shows/${id}?**`, async (route) => {
    await held;
    await route.continue();
  });
  await link.click();
  await expect(page.locator("#page-loading-bar")).toBeAttached();
  release();
  await expect(page.getByRole("link", { name: /Back to Shows/ })).toBeVisible();
  await expect(page.locator("#page-loading-bar")).not.toBeAttached();
  expect(new Set(loads)).toEqual(new Set([`/admin/shows/${id}`]));
});
