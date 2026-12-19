import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { addTimelineFacts, seedShowList } from "../support/public-show-list-seed";
import { chooseBand, filterBar } from "../support/show-filters";

// The year list as a timeline (HSA-385). Each test runs at phone, tablet and desktop widths (the
// projects in playwright.config.ts); `checkPage` adds 1440 px and 390 px. Other tests write
// shows too, so the test reads only its own invented year and names.
test.describe("the year list's timeline", () => {
  test("the pill row reads the year; month headings, and cards with the header strip, the setlist, its notes and the incomplete reason", async ({ page, request }) => {
    const fixture = await seedShowList();
    const facts = await addTimelineFacts(fixture);
    const year = fixture.year;
    const html = await (await request.get(`/shows/${year}`)).text();
    for (const secret of [...fixture.secret, facts.secretAct, facts.secretNote]) expect(html, secret).not.toContain(secret);

    await page.goto(`/shows/${year}`);
    // The pill row (HSA-594): the Years pill reads the year, and the count is the year's shows.
    await expect(filterBar(page).locator('[data-pill="years"]')).toHaveText(new RegExp(`^${year}`));
    await expect(filterBar(page).getByRole("status")).toHaveText("5 shows");

    // The year-only show comes first, under its own heading; then the months in order.
    const headings = page.locator("main h2, article h2").filter({ hasText: /Month not known| \d{4}$/ });
    await expect(headings.first()).toHaveText("Month not known");
    await expect(page.getByRole("heading", { level: 2, name: `March ${year}` }).getByRole("link")).toHaveAttribute("href", `/shows/${year}-03`);

    // A card is a slim show page (HSA-585): the header strip with the band, then the Complete view's setlist and notes.
    const two = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}-03-01`) }) });
    await expect(two.locator("[data-card-header]")).toHaveClass(/bg-band-bg/);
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
    await expect(one.getByText("No setlist is known for this show.")).toBeVisible();

    const three = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${year}-05-13`) }) });
    // The bill line left the card (HSA-585).
    await expect(three).toHaveCount(1);
    await expect(three.getByText(`Opened for ${facts.headliner}; with ${facts.partner}`)).toHaveCount(0);

    // A partial date says "(not certain)"; its words are the hover text.
    await expect(page.locator('[data-uncertain][title="Date not known exactly"]')).toHaveCount(2);

    // A month list has the same row: its Years pill reads the month, with ‹ › to the months either side.
    await page.goto(`/shows/${year}-05`);
    await expect(filterBar(page).locator('[data-pill="years"]')).toHaveText(new RegExp(`^May ${year}`));
    await expect(filterBar(page).getByRole("link", { name: `After: June ${year}` })).toHaveAttribute("href", `/shows/${year}-06`);
  });

  test("the pills filter the year's cards in the browser, and the address follows", async ({ page }) => {
    const fixture = await seedShowList();
    const path = `/shows/${fixture.year}`;
    await page.goto(path);
    const cards = page.locator("[data-show-card]:visible");
    await expect(cards).toHaveCount(5);
    // The invented bands fall in two groups: Hunter's other bands (Ad Hoc) and a band he sat in with.
    await chooseBand(page, "Guest Appearances");
    await expect(page).toHaveURL(new RegExp(`${path}\\?band=guest-appearances$`));
    await expect(filterBar(page).getByRole("status")).toHaveText("1 of 5 shows");
    await expect(cards).toHaveCount(1);
    await filterBar(page).getByRole("button", { name: "Clear" }).click();
    await expect(cards).toHaveCount(5);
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
    // The Years pill, first in the row, is in the window.
    await expect(filterBar(page).locator('[data-pill="years"]')).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
