import { expect, test } from "@playwright/test";

test("the page head links the icons, the apple icon and the manifest, and no icon file is missing", async ({ page, request }) => {
  await page.goto("/about");
  // Next.js streams the metadata links, so they may sit outside the <head> element.
  const hrefs = await page.locator("link").evaluateAll((links) =>
    links.map((link) => ({ rel: link.getAttribute("rel"), href: link.getAttribute("href"), crossOrigin: link.getAttribute("crossorigin") })),
  );
  const hrefOf = (rel: string) => hrefs.filter((link) => link.rel === rel).map((link) => link.href ?? "");
  expect(hrefOf("icon").some((href) => href.includes("/favicon.ico"))).toBe(true);
  expect(hrefOf("icon").some((href) => href.includes("/icon.svg"))).toBe(true);
  expect(hrefOf("apple-touch-icon").some((href) => href.includes("/apple-icon.png"))).toBe(true);
  expect(hrefOf("manifest")).toEqual(["/site.webmanifest"]);
  // Fetched with credentials, so a site behind a password does not prompt again.
  expect(hrefs.find((link) => link.rel === "manifest")?.crossOrigin).toBe("use-credentials");

  const linked = [...hrefOf("icon"), ...hrefOf("apple-touch-icon"), ...hrefOf("manifest")];
  for (const href of linked) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
  }

  const manifest = await (await request.get("/site.webmanifest")).json();
  for (const icon of manifest.icons as { src: string; type: string }[]) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"], icon.src).toBe(icon.type);
  }
});
