import { expect, test, type Page } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicPlaces } from "../support/public-place-seed";
import { seedPublicSongs } from "../support/public-song-seed";
import { query } from "../support/auth-fixtures";
import { entity, listValue, row } from "../support/show-builder";

// HSA-443: the song and place lists are one table each. The search filters the rows in the
// browser as you type, the headings sort, and the address keeps the state. Each test runs at
// phone, tablet and desktop widths. Invented data only.

/**
 * Record every request for the list's own path from now on, and mark the document. A page load (a
 * navigation) starts a new document, which drops the mark; `replaceState` keeps it. The menu's
 * links prefetch after the load, so wait for the network to go quiet first.
 */
async function watchNetwork(page: Page): Promise<{ requests: string[]; samePage: () => Promise<boolean> }> {
  await page.waitForLoadState("networkidle");
  const path = new URL(page.url()).pathname;
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === path) requests.push(request.url());
  });
  await page.evaluate(() => Object.assign(window, { instantMark: true }));
  return { requests, samePage: () => page.evaluate(() => "instantMark" in window) };
}

/** The list's table, by its name ("Songs", "Venues"). */
const listTable = (page: Page) => page.getByRole("table", { name: /^(Songs|Venues)$/ });

/** The text of the first cell of each row in view, top to bottom. */
async function namesInView(page: Page): Promise<string[]> {
  return listTable(page).locator("tbody tr:not([hidden]) td:first-child").allInnerTexts();
}

/** The numbers of a column in the rows in view, top to bottom. */
async function numbersInView(page: Page, column: number): Promise<number[]> {
  const texts = await listTable(page).locator(`tbody tr:not([hidden]) td:nth-child(${column})`).allInnerTexts();
  return texts.map((text) => Number.parseInt(text, 10));
}

const descending = (values: number[]) => values.every((value, i) => i === 0 || values[i - 1] >= value);
const ascending = (values: number[]) => values.every((value, i) => i === 0 || values[i - 1] <= value);

test.describe("the song list filters and sorts in the browser", () => {
  test("typing filters at once with no request; clearing restores every row", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto("/songs");
    const box = page.getByRole("searchbox", { name: "Search titles" });
    const status = page.getByRole("status");
    const all = await status.innerText();
    const seen = await watchNetwork(page);

    // Case does not matter, and the text matches anywhere in the title (accents: the unit tests).
    await box.fill(fixture.tag.toUpperCase());
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: fixture.titles.opener, exact: true })).toBeVisible();
    await expect(status).toHaveText(/^\d+ of \d+ songs$/);
    for (const name of await namesInView(page)) expect(name.toLowerCase()).toContain(fixture.tag);

    await box.fill(fixture.titles.main);
    await expect(page.getByRole("link", { name: fixture.titles.opener, exact: true })).toBeHidden();
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(fixture.titles.main);

    await box.fill("");
    await expect(status).toHaveText(all);
    await expect(page).toHaveURL(/\/songs$/);
    expect(seen.requests).toEqual([]);
    expect(await seen.samePage()).toBe(true);
  });

  test("a heading sorts both ways; the address keeps the state; a reload and Back restore it", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}`);
    const setlists = page.getByRole("columnheader", { name: /Documented setlists/ });
    const seen = await watchNetwork(page);

    // The list opens sorted by count, most first (user, 2026-12-23): the address names no sort.
    // The columns: Song, Written by, Documented setlists, First and Last documented (HSA-673).
    await expect(setlists).toHaveAttribute("aria-sort", "descending");
    expect(descending(await numbersInView(page, 3))).toBe(true);

    await setlists.getByRole("button").click();
    await expect(setlists).toHaveAttribute("aria-sort", "ascending");
    // The plain sort needs no "sort" in the address; its other direction names only "dir" (`instantHref`).
    await expect(page).toHaveURL(/[?&]dir=asc/);
    expect(new URL(page.url()).searchParams.has("sort")).toBe(false);
    expect(ascending(await numbersInView(page, 3))).toBe(true);
    expect(seen.requests).toEqual([]);
    expect(await seen.samePage()).toBe(true);

    const order = await namesInView(page);
    await page.reload();
    await expect(page.getByRole("searchbox", { name: "Search titles" })).toHaveValue(fixture.tag);
    await expect(setlists).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(() => namesInView(page)).toEqual(order);

    // Open a song and come Back: the search and the sort are still there.
    await page.getByRole("link", { name: fixture.titles.main, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/songs/${fixture.slugs.main}$`));
    await page.goBack();
    await expect(page.getByRole("searchbox", { name: "Search titles" })).toHaveValue(fixture.tag);
    await expect(setlists).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(() => namesInView(page)).toEqual(order);
  });

  test("a writer that is not a name of the list is no filter; the bar holds the three pills (HSA-673)", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}&wrote=bogus`);
    await expect(page.getByRole("status")).toHaveText(/^3 of \d+ songs$/);
    // The pills are in the filter bar; "Written by" is a column heading too.
    const bar = page.getByRole("search", { name: "Songs" });
    for (const name of ["Written by", "Sung by", "Band or player"]) await expect(bar.getByRole("button", { name, exact: true })).toBeVisible();
    // "Written by" opens a list of writers that narrows as you type (the picks: tests/db/song-list-filters.test.ts).
    await bar.getByRole("button", { name: "Written by", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Written by" }).getByRole("combobox", { name: "Find a writer" })).toBeVisible();
  });

  test("the list with a search has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}&sort=last`);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    await checkPage(page, `/songs?q=${fixture.tag}&sort=last`);
  });

  test("the quick \"who wrote it\" choices are links that pick a group, show which is on, and clear on a second click (HSA-682)", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await writeLongCredits(fixture.titles.main);
    await page.goto(`/songs?q=${fixture.tag}`);
    const choices = page.getByRole("navigation", { name: "Who wrote it" });
    for (const name of ["Hunter", "Hunter with others", "Non-Hunter", "Traditional"]) await expect(choices.getByRole("link", { name: new RegExp(`^${name} \\d+$`) })).toBeVisible();
    // The main song has writers who are not Hunter: "Non-Hunter" keeps it, "Hunter" leaves it out.
    const others = choices.getByRole("link", { name: /^Non-Hunter \d+$/ });
    await others.click();
    await expect(page).toHaveURL(/[?&]group=others/);
    await expect(choices.getByRole("link", { name: /^Non-Hunter \d+$/ })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    // The search stays, and a second click clears the group.
    await expect(page.getByRole("searchbox", { name: "Search titles" })).toHaveValue(fixture.tag);
    await choices.getByRole("link", { name: /^Non-Hunter \d+$/ }).click();
    await expect(page).not.toHaveURL(/group=/);
    await choices.getByRole("link", { name: /^Hunter \d+$/ }).click();
    await expect(page).toHaveURL(/[?&]group=hunter(&|$)/);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeHidden();
  });

  test("at 820 and 768 px the whole table shows with no sideways scroll, with a long title and many writers (HSA-682)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths.");
    const fixture = await seedPublicSongs();
    await writeLongCredits(fixture.titles.main);
    const title = `A Long Invented Song Title For The Width Test ${fixture.tag}`;
    await query(`UPDATE works SET title = $1 WHERE title = $2`, [title, fixture.titles.main]);
    for (const width of [820, 768]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/songs?q=${fixture.tag}`);
      await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
      const region = page.getByRole("region", { name: "Songs" });
      const overflow = await region.evaluate((box) => box.scrollWidth - box.clientWidth);
      expect(overflow, `the table scrolls sideways at ${width} px`).toBeLessThanOrEqual(0);
      expect(await region.getAttribute("tabindex")).toBeNull();
    }
  });
});

/** Give a song six writers with long last names, joined by "/" with no space: the longest "Written by" cells of the data are like it. */
async function writeLongCredits(title: string): Promise<void> {
  const [work] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [title]);
  const words = await listValue("credit_roles", "name", "words");
  for (const [position, last] of ["Kreutzmannson", "Constantinople", "Featherstonehaugh", "Hartmannsworth", "Wolverhampton", "Throckmorton"].entries()) {
    const id = await entity("PERSON");
    await row("people", ["id", "name", "lastName", "key"], [id, `Invented ${last}`, last, `invented-${last.toLowerCase()}-${id}`]);
    await row("credits", ["id", "workId", "personId", "roleId", "kind", "position"], [await entity("CREDIT"), work.id, id, words, "ATTRIBUTED", position + 10]);
  }
}

test.describe("the place list filters and sorts in the browser", () => {
  test("typing filters at once with no request, and matches the town; clearing restores every row", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto("/places");
    const box = page.getByRole("searchbox", { name: "Search venues and towns" });
    const status = page.getByRole("status");
    const all = await status.innerText();
    const seen = await watchNetwork(page);

    // The town's name finds its venues.
    await box.fill(fixture.names.city);
    await expect(page.getByRole("table").getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeVisible();
    await expect(page.getByRole("table").getByRole("link", { name: fixture.names.club, exact: true })).toBeVisible();
    await box.fill(fixture.names.club);
    await expect(page.getByRole("table").getByRole("link", { name: fixture.names.hallNew, exact: true })).toBeHidden();

    await box.fill("");
    await expect(status).toHaveText(all);
    expect(seen.requests).toEqual([]);
    expect(await seen.samePage()).toBe(true);
  });

  test("most shows first by default; the Shows heading reverses; a reload and Back restore the state", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places?q=${fixture.tag}`);
    const shows = page.getByRole("columnheader", { name: /Shows/ });
    await expect(shows).toHaveAttribute("aria-sort", "descending");
    expect(descending(await numbersInView(page, 3))).toBe(true);

    await shows.getByRole("button").click();
    await expect(shows).toHaveAttribute("aria-sort", "ascending");
    await expect(page).toHaveURL(/dir=asc/);
    expect(ascending(await numbersInView(page, 3))).toBe(true);
    const order = await namesInView(page);

    await page.reload();
    await expect(shows).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(() => namesInView(page)).toEqual(order);

    await page.getByRole("table").getByRole("link", { name: fixture.names.club, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/places/${fixture.slugs.club}$`));
    await page.goBack();
    await expect(page.getByRole("searchbox", { name: "Search venues and towns" })).toHaveValue(fixture.tag);
    await expect(shows).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(() => namesInView(page)).toEqual(order);
  });

  // HSA-673: no "Browse by place" block; the country is a pill, and the server reads the list again.
  test("the Country pill picks a country: the list and the header follow, and the pick clears", async ({ page }) => {
    const [a, b] = [await seedPublicPlaces(), await seedPublicPlaces()];
    await page.goto("/places");
    await expect(page.getByRole("heading", { name: "Browse by place" })).toHaveCount(0);
    // The pills are in the filter bar; "Town" is a column heading too.
    const bar = page.getByRole("search", { name: "Venues" });
    for (const name of ["Country", "State", "Town", "Band or player"]) await expect(bar.getByRole("button", { name, exact: true })).toBeVisible();

    await bar.getByRole("button", { name: "Country", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "Country" });
    await panel.getByRole("combobox", { name: "Find a country" }).fill(a.names.country);
    // Each name has its count of venues beside it (HSA-673).
    await expect(panel.getByRole("option", { name: a.names.country })).toHaveText(new RegExp(`${a.names.country}\\s*\\d+$`));
    await panel.getByRole("option", { name: a.names.country }).click();
    await expect(page).toHaveURL(new RegExp(`country=${a.slugs.country}`));
    await expect(page.getByRole("button", { name: `Country: ${a.names.country}` })).toBeVisible();
    await expect(listTable(page).getByRole("link", { name: a.names.club, exact: true })).toBeVisible();
    await expect(listTable(page).getByRole("link", { name: b.names.club, exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "Clear Country" }).click();
    await expect(page).toHaveURL(/\/places$/);
    await expect(listTable(page).getByRole("link", { name: b.names.club, exact: true })).toBeVisible();
  });

  test("on a phone, the count of the list has its own line under the pills, in view (HSA-673)", async ({ page }) => {
    await seedPublicPlaces();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/places");
    const count = page.getByRole("search", { name: "Venues" }).getByRole("status");
    await expect(count).toHaveText(/\d+ venues?$/);
    const [box, pill] = [await count.boundingBox(), await page.getByRole("button", { name: "Country", exact: true }).boundingBox()];
    expect(box && pill && box.x + box.width <= 390 && box.y >= pill.y + pill.height).toBe(true);
  });

  test("every column sorts, the town too", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto(`/places?q=${fixture.tag}`);
    for (const name of ["Venue", "Town", "Shows", "First", "Last"]) {
      const heading = page.getByRole("columnheader", { name: new RegExp(`^${name}`) });
      await heading.getByRole("button").click();
      await expect(heading).not.toHaveAttribute("aria-sort", "none");
    }
  });
});
