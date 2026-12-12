import { expect, test, type Page } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { seedPublicPlaces } from "../support/public-place-seed";
import { seedPublicSongs } from "../support/public-song-seed";
import { compareNames } from "@/lib/order/names";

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
  return texts.map((text) => Number(text));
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

    await setlists.getByRole("button").click();
    await expect(setlists).toHaveAttribute("aria-sort", "descending");
    await expect(page).toHaveURL(/sort=plays&dir=desc/);
    expect(descending(await numbersInView(page, 2))).toBe(true);

    await setlists.getByRole("button").click();
    await expect(setlists).toHaveAttribute("aria-sort", "ascending");
    await expect(page).toHaveURL(/sort=plays&dir=asc/);
    expect(ascending(await numbersInView(page, 2))).toBe(true);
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

  test("an unknown tab in the address shows every row under All", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}&wrote=bogus`);
    await expect(page.getByRole("status")).toHaveText(/^3 of \d+ songs$/);
    await expect(page.getByRole("navigation", { name: "Who wrote it" }).locator('[aria-current="true"]')).toHaveText("All");
  });

  test("the list with a search has no WCAG 2.2 AA violations and no sideways scroll", async ({ page }) => {
    const fixture = await seedPublicSongs();
    await page.goto(`/songs?q=${fixture.tag}&sort=last`);
    await expect(page.getByRole("link", { name: fixture.titles.main, exact: true })).toBeVisible();
    await checkPage(page, `/songs?q=${fixture.tag}&sort=last`);
  });
});

test.describe("the place list filters and sorts in the browser", () => {
  test("typing filters at once with no request, and matches the town; clearing restores every row", async ({ page }) => {
    const fixture = await seedPublicPlaces();
    await page.goto("/places");
    const box = page.getByRole("searchbox", { name: "Search venues, towns and regions" });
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
    await expect(page.getByRole("searchbox", { name: "Search venues, towns and regions" })).toHaveValue(fixture.tag);
    await expect(shows).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(() => namesInView(page)).toEqual(order);
  });

  // HSA-489: the countries above the table follow the search and the sort, in the browser.
  test("the countries follow the search and the sort; a reload and Back keep them", async ({ page }) => {
    const [a, b] = [await seedPublicPlaces(), await seedPublicPlaces()];
    await page.goto("/places");
    const countries = page.getByRole("region", { name: "Browse by place" }).getByRole("listitem");
    const order = async () => {
      const texts = await countries.allInnerTexts();
      const at = (name: string) => texts.findIndex((text) => text.startsWith(name));
      return Math.sign(at(a.names.country) - at(b.names.country));
    };
    const aFirst = Math.sign(compareNames(a.names.country, b.names.country));
    const seen = await watchNetwork(page);

    // The search keeps only the country of the matching venue.
    await page.getByRole("searchbox", { name: "Search venues, towns and regions" }).fill(a.tag);
    await expect(countries).toHaveCount(1);
    await expect(countries).toHaveText(new RegExp(`^${a.names.country}`));
    await page.getByRole("searchbox", { name: "Search venues, towns and regions" }).fill("");
    await expect(countries.filter({ hasText: b.names.country })).toHaveCount(1);

    // The Venue heading orders the countries by name, both ways (both countries have 6 shows).
    const venue = page.getByRole("columnheader", { name: /Venue/ });
    await venue.getByRole("button").click();
    await expect.poll(order).toBe(aFirst);
    await venue.getByRole("button").click();
    await expect(page).toHaveURL(/sort=name&dir=desc/);
    await expect.poll(order).toBe(-aFirst);
    expect(seen.requests).toEqual([]);

    await page.reload();
    await expect.poll(order).toBe(-aFirst);
    await countries.getByRole("link", { name: a.names.country, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/places/${a.slugs.country}$`));
    await page.goBack();
    await expect.poll(order).toBe(-aFirst);
  });
});
