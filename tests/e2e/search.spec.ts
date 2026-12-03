import { expect, test } from "../support/e2e";
import { expectAccessibleAndFits } from "../support/page-checks";
import { seedShowList } from "../support/public-show-list-seed";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
test.describe("search (HSA-303)", () => {
  test("the results page finds a song by its name, and by a match spelling, and leaks nothing private", async ({ page, request }) => {
    const fixture = await seedShowList();
    const path = `/search?q=${encodeURIComponent(fixture.names.alpha.toLowerCase())}`;

    // The server HTML, with no JavaScript.
    const html = await (await request.get(path)).text();
    expect(html).toContain(`/songs/${fixture.slugs.alpha}`);
    expect(html).toContain('content="noindex');
    for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Songs" }).getByRole("link", { name: fixture.names.alpha })).toHaveAttribute("href", `/songs/${fixture.slugs.alpha}`);

    // A private match spelling finds the song; the page shows the song's own title, not the spelling.
    const bySpelling = await (await request.get(`/search?q=${encodeURIComponent(fixture.matchSpelling)}`)).text();
    expect(bySpelling).toContain(`/songs/${fixture.slugs.alpha}`);
    expect(bySpelling).toContain(fixture.names.alpha);
  });

  test("a typed date lists the public shows of that day, marked when they do not count", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto(`/search?q=${fixture.year}-08-01`);
    const canceled = page.getByRole("link", { name: /^August 1,/ });
    await expect(canceled).toHaveAttribute("href", `/shows/${fixture.shows[6]}`);
    await expect(page.getByText("Canceled")).toBeVisible();
    // The private show of September 1 is never found.
    await page.goto(`/search?q=${fixture.year}-09-01`);
    await expect(page.getByText(/lists no show for/)).toBeVisible();
  });

  test("a search with no result says so; an empty search gives a hint", async ({ page }) => {
    await page.goto("/search?q=zzzznothingzzzz");
    await expect(page.getByRole("status")).toContainText("Nothing found");
    await page.goto("/search");
    await expect(page.getByText(/Type part of a name/)).toBeVisible();
  });

  test("the header box suggests as you type, and Enter goes to the results page", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto("/");
    const box = page.getByRole("search", { name: "Site" }).getByRole("searchbox");
    const suggestion = page.getByRole("list", { name: "Suggestions" }).getByRole("link", { name: new RegExp(fixture.names.beta) });
    // Typing before the page is interactive is lost: type again until the suggestions show.
    await expect(async () => {
      await box.fill("");
      await box.fill(fixture.names.beta.toLowerCase());
      await expect(suggestion).toBeVisible({ timeout: 1500 });
    }).toPass();
    await expect(suggestion).toHaveAttribute("href", `/songs/beta-song-${fixture.names.beta.split(" ").at(-1)}`);
    await box.press("Escape");
    await expect(page.getByRole("list", { name: "Suggestions" })).toBeHidden();
    await box.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);
  });

  test("the search page has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedShowList();
    for (const path of ["/search", `/search?q=${encodeURIComponent(fixture.names.alpha)}`, `/search?q=${fixture.year}-08-01`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
      await expectAccessibleAndFits(page);
    }
  });
});
