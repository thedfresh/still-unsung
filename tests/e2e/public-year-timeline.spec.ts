import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { addTimelineFacts, seedShowList } from "../support/public-show-list-seed";

// The year list as a timeline (HSA-385). Each test runs at phone, tablet and desktop widths (the
// projects in playwright.config.ts); `checkPage` adds 1440 px and 390 px. Other tests write
// shows too, so the test reads only its own invented year and names.
test.describe("the year list's timeline", () => {
  test("the year strip marks the year; month headings and cards carry the bill, the note and the incomplete reason", async ({ page, request }) => {
    const fixture = await seedShowList();
    const facts = await addTimelineFacts(fixture);
    const year = fixture.year;
    const html = await (await request.get(`/shows/${year}`)).text();
    for (const secret of [...fixture.secret, facts.secretAct, facts.secretNote]) expect(html, secret).not.toContain(secret);

    await page.goto(`/shows/${year}`);
    const strip = page.getByRole("navigation", { name: "Years with shows" });
    await expect(strip.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(strip.getByRole("link", { name: new RegExp(`^${year}\\b.*5 shows$`) })).toHaveAttribute("aria-current", "page");

    // The year-only show comes first, under its own heading; then the months in order.
    const headings = page.locator("main h2, article h2").filter({ hasText: /Month not known| \d{4}$/ });
    await expect(headings.first()).toHaveText("Month not known");
    await expect(page.getByRole("heading", { level: 2, name: `March ${year}` }).getByRole("link")).toHaveAttribute("href", `/shows/${year}-03`);

    const two = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}-03-01`) }) });
    // An incomplete setlist is a small pill; the reason is its hover text. The card has no song count.
    const reason = `Setlist incomplete: ${facts.reason.charAt(0).toLowerCase()}${facts.reason.slice(1)}`;
    const pill = two.locator(`[title="${reason}"]`);
    await expect(pill).toHaveCount(1);
    await expect(pill).toBeVisible();
    await expect(pill).toContainText("Incomplete");
    await expect(two.getByText(/^Notes First line of the show note with a song in it, .*…$/)).toBeVisible();
    await expect(two.getByText(/^3 songs and a fragment of /)).toHaveCount(0);

    const three = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}-05-13`) }) });
    await expect(three.getByText(`Opened for ${facts.headliner}; with ${facts.partner}`)).toBeVisible();

    // A partial date carries a small "?" mark; its words are the hover text.
    await expect(page.locator('[data-uncertain][title="Date not known exactly"]')).toHaveCount(2);

    // On a month list the year stays marked, but not as the page on view.
    await page.goto(`/shows/${year}-05`);
    await expect(page.getByRole("navigation", { name: "Years with shows" }).locator('[aria-current="true"]')).toHaveText(new RegExp(`^${year}`));
  });

  test("the band chips list only the groups with a show that year, and All bands", async ({ page }) => {
    const fixture = await seedShowList();
    await page.goto(`/shows/${fixture.year}`);
    const chips = page.getByRole("navigation", { name: "Band groups" }).getByRole("link");
    // The invented bands fall in two groups: Hunter's other bands (Ad Hoc) and a band he sat in with.
    await expect(chips).toHaveText([/^All bands \(\d+\)$/, /^Ad Hoc \(\d+\)$/, /^Guest Appearances \(\d+\)$/]);
    await expect(chips.filter({ hasText: "(0)" })).toHaveCount(0);
    await checkPage(page, `/shows/${fixture.year}`);
  });

  test("at 390 px nothing scrolls sideways but the year strip; axe passes at both widths", async ({ page }) => {
    const fixture = await seedShowList();
    await addTimelineFacts(fixture);
    const path = `/shows/${fixture.year}`;
    await checkPage(page, path);

    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(path);
    const scrollers = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowX))
        .map((el) => (el.hasAttribute("data-year-strip") ? "year strip" : `${el.tagName} ${el.className}`)),
    );
    expect(scrollers.filter((one) => one !== "year strip")).toEqual([]);
    // The strip opens scrolled so the year on view is in the window.
    const here = page.getByRole("navigation", { name: "Years with shows" }).locator('[aria-current="page"]');
    await expect(here).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
