import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { addTimelineFacts, seedShowList } from "../support/public-show-list-seed";
import { closePanel, datesPill, filterBar, openPill } from "../support/show-filters";

// The year list as a timeline (HSA-385). Each test runs at phone, tablet and desktop widths (the
// projects in playwright.config.ts); `checkPage` adds 1440 px and 390 px. Other tests write
// shows too, so the test reads only its own invented year and names.
test.describe("the year list's timeline", () => {
  test("the pill row reads the year; the year's heading, and cards with the header strip, the setlist, its notes and the incomplete reason", async ({ page, request }) => {
    const fixture = await seedShowList();
    const facts = await addTimelineFacts(fixture);
    const year = fixture.year;
    const html = await (await request.get(`/shows/${year}`)).text();
    for (const secret of [...fixture.secret, facts.secretAct, facts.secretNote]) expect(html, secret).not.toContain(secret);

    await page.goto(`/shows/${year}`);
    // The date address is the one show list (HSA-631): the Dates pill reads the year, and the count is the year's shows of every show.
    await expect(datesPill(page)).toHaveText(String(year));
    await expect(filterBar(page).getByRole("status")).toHaveText(/^5 of \d+ shows$/);

    // A year's list is by month (HSA-671): the year-only shows first, under "Month not known", each heading with its count; the year's heading hides.
    await expect(page.locator(`#shows-${year}`)).toBeHidden();
    const months = page.locator("[data-month-heading]:visible");
    await expect(months.first()).toHaveText(/^Month not known\d+ shows?$/);
    await expect(months.filter({ hasText: /^May/ })).toHaveText(/^May2 shows$/);

    // A show is one row (HSA-671): the date, the band and the place, then the Complete view's setlist and notes.
    const two = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}-03-01`) }) });
    await expect(two.locator("[data-card-header]")).toHaveClass(/line-head/);
    await expect(two.locator("[data-card-band]")).toHaveText(fixture.names.bandA);
    await expect(two.locator("[data-set-line]")).toHaveCount(1);
    await expect(two.locator("[data-set-line] .card-segue", { hasText: ">" })).toHaveCount(1);
    // The fragment leaves the line for a numbered note; the incomplete reason follows the notes, with no number.
    const notes = two.locator("[data-card-notes]");
    await expect(notes.locator("li")).toHaveCount(1);
    await expect(notes.locator("li")).toContainText(fixture.names.gamma);
    const reason = `Setlist incomplete: ${facts.reason.charAt(0).toLowerCase()}${facts.reason.slice(1)}`;
    await expect(notes.locator("p").last()).toHaveText(reason);
    // No first note, no song count, no pills, and no recording.
    await expect(two.getByText(/First line of the show note/)).toHaveCount(0);
    await expect(two.getByText(/^3 songs and a fragment of /)).toHaveCount(0);
    await expect(two.getByText("Incomplete", { exact: true })).toHaveCount(0);
    await expect(two.getByRole("img", { name: "Has a recording" })).toHaveCount(0);

    // A show with no setlist says so in one line.
    const one = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}$`) }) });
    await expect(one.getByText("No setlist known", { exact: true })).toBeVisible();

    const three = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}-05-13`) }) });
    // The bill line left the card (HSA-585).
    await expect(three).toHaveCount(1);
    await expect(three.getByText(`Opened for ${facts.headliner}; with ${facts.partner}`)).toHaveCount(0);

    // A date with no day has no mark of its own: the "?" means doubt only (plan log, 2026-12-23).
    await expect(one.locator("h3 [data-uncertain]")).toHaveCount(0);

    // A month address has the same row: its Dates pill reads the month, and the header has ‹ › to the months either side (HSA-672).
    await page.goto(`/shows/${year}-05`);
    await expect(datesPill(page)).toHaveText(`May ${year}`);
    const hero = page.locator("[data-band-hero]");
    await expect(hero.getByRole("link", { name: `After: June ${year}` })).toHaveAttribute("href", `/shows/${year}-06`);
    await expect(page.locator("[data-show-card]:visible")).toHaveCount(2);
    // ‹ › filter in place (HSA-631): the address, the title and the pill follow, with no page load.
    const loads: string[] = [];
    page.on("request", (one) => void (one.resourceType() === "document" && loads.push(one.url())));
    await expect(async () => {
      await hero.getByRole("link", { name: `Before: April ${year}` }).click();
      await expect(page).toHaveURL(new RegExp(`/shows/${year}-04$`), { timeout: 1000 });
    }).toPass();
    await expect(page.locator("[data-show-card]:visible")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`April ${year}`);
    await expect(datesPill(page)).toHaveText(`April ${year}`);
    expect(loads).toEqual([]);
  });

  test("the pills filter the year's cards in the browser, and the address follows", async ({ page }) => {
    const fixture = await seedShowList();
    const path = `/shows/${fixture.year}`;
    await page.goto(path);
    const cards = page.locator("[data-show-card]:visible");
    await expect(cards).toHaveCount(5);
    // The invented bands fall in two groups: Hunter's other bands (Ad Hoc) and a band he sat in with.
    // An old address's band group (HSA-679: new picks go through Band or player).
    await page.goto(`${path}?band=guest-appearances`);
    await expect(page).toHaveURL(new RegExp(`${path}\\?band=guest-appearances$`));
    await expect(filterBar(page).getByRole("status")).toHaveText(/^1 of \d+ shows$/);
    await expect(cards).toHaveCount(1);
    // Clear all clears the year too: the whole list, at /shows (HSA-631).
    await filterBar(page).getByRole("link", { name: "Clear all" }).click();
    await expect(page).toHaveURL(/\/shows$/);
    await expect(filterBar(page).getByRole("status")).toHaveText(/^\d+ shows$/);
    await checkPage(page, path);
  });

  test("at 390 px nothing scrolls sideways but the pill row; axe passes at both widths", async ({ page }) => {
    const fixture = await seedShowList();
    await addTimelineFacts(fixture);
    const path = `/shows/${fixture.year}`;
    await checkPage(page, path);

    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(path);
    const scrollers = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowX))
        .map((el) => (el.closest('[role="search"]') ? "pill row" : `${el.tagName} ${el.className}`)),
    );
    expect(scrollers.filter((one) => one !== "pill row")).toEqual([]);
    // The Dates pill, first in the row, is in the window, and its picker opens as a sheet inside it (HSA-672).
    await expect(datesPill(page)).toBeInViewport({ ratio: 1 });
    const sheet = await openPill(page, "Dates");
    await expect(sheet.locator("[data-grab-bar]")).toBeVisible();
    // The sheet is inside the window; the test data spans centuries, so its years scroll inside it.
    await expect(page.locator("[data-panel-box]")).toBeInViewport({ ratio: 1 });
    await closePanel(sheet);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
