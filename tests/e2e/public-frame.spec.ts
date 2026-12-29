import { expect, test, type Page } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedShowList } from "../support/public-show-list-seed";

// HSA-380: the site frame of round 3 (cream header with the logo, the main menu and the wide search
// box; the footer). These tests set their own widths, 1440 px and 390 px, so they run once.
test.describe("public site frame", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests set their own widths: 1440 px and 390 px.");
  });

  /** Every image and font the page asks for, from the first request on. */
  function watchFiles(page: Page): string[] {
    const files: string[] = [];
    page.on("request", (request) => {
      if (["image", "font"].includes(request.resourceType())) files.push(request.url());
    });
    return files;
  }

  test("at 1440 px the header shows the logo, the menu and the wide search box; images and fonts are the app's own", async ({ page }) => {
    await seedShowList();
    const files = watchFiles(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/shows");
    const header = page.getByRole("banner");

    const home = header.getByRole("link", { name: "StillUnsung home" });
    await expect(home).toHaveAttribute("href", "/");
    const logo = home.getByRole("img");
    await expect(logo).toHaveAttribute("width", "385");
    await expect(logo).toHaveAttribute("height", "276");
    expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    const menu = header.getByRole("navigation", { name: "Main" });
    await expect(header.getByRole("button", { name: "Menu" })).toBeHidden();
    await expect(menu.getByRole("link", { name: "Shows" })).toHaveAttribute("aria-current", "page");
    for (const name of ["Songs", "Places", "Bands"]) await expect(menu.getByRole("link", { name })).toBeVisible();
    // HSA-667: Explore follows Bands, and no "Guides" item is left.
    await expect(menu.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/explore");
    const labels = await menu.getByRole("link").allTextContents();
    expect(labels.indexOf("Explore")).toBe(labels.indexOf("Bands") + 1);
    expect(labels).not.toContain("Guides");

    const box = header.getByRole("combobox", { name: "Search the archive" });
    await expect(box).toBeVisible();
    expect((await box.boundingBox())!.width).toBeGreaterThanOrEqual(400);

    // The footer keeps the newsletter form and the license line.
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "RSS feed" })).toHaveAttribute("href", "/rss.xml");
    await expect(footer.getByLabel("Email address")).toBeVisible();
    await expect(footer).toContainText("CC BY 4.0, except where noted");

    const origin = new URL(page.url()).origin;
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((url) => new URL(url).origin !== origin)).toEqual([]);
    // Every image on the page has its size set.
    const unsized = await page.locator("img").evaluateAll((imgs) => imgs.filter((img) => !img.getAttribute("width") || !img.getAttribute("height")).length);
    expect(unsized).toBe(0);
  });

  test("at 390 px the menu button opens the same links, and Escape closes the menu and returns focus", async ({ page }) => {
    await seedShowList();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/shows");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "StillUnsung home" })).toBeVisible();
    await expect(header.getByRole("combobox", { name: "Search the archive" })).toBeVisible();

    const button = header.getByRole("button", { name: "Menu" });
    const menu = page.locator("#main-menu");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();

    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Shows", "Songs", "Places", "Bands", "Explore"]) await expect(menu.getByRole("link", { name })).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(menu.getByRole("link", { name: "Shows" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
  });

  // One test per page: each gets its own 30 s. The shows index lists every show in the database,
  // and the browser tests share one database, so that page grows with the suite. Four pages at two
  // widths in one test passed 30 s in CI.
  for (const path of ["/", "/shows", "/songs", "/about"]) {
    test(`${path} passes checkPage at both widths`, async ({ page }) => {
      await seedShowList();
      await checkPage(page, path);
    });
  }
});
