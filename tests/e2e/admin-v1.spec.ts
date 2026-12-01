import AxeBuilder from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { seedShowForReview } from "../support/show-review-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function checkPage(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  await noSidewaysScroll(page);
}

/** Three works whose plain order differs from their sort order (leading articles are ignored). */
async function seedWorks(tag: string): Promise<number[]> {
  const kind = (await query<{ id: number }>(`INSERT INTO work_kinds (name) VALUES ($1) RETURNING id`, [`kind ${tag}`]))[0].id;
  const ids: number[] = [];
  for (const title of [`The Yak Song ${tag}`, `Wolf Song ${tag}`, `An Apple Tune ${tag}`]) {
    const entity = (await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('WORK') RETURNING id`))[0].id;
    await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, $2, $3, now())`, [entity, title, kind]);
    ids.push(entity);
  }
  return ids;
}

test.describe("signed out", () => {
  for (const path of ["/admin/works", "/admin/people", "/admin/bands", "/admin/places"]) {
    test(`${path} reads no data and goes to sign in`, async ({ page, request }) => {
      const tag = randomBytes(3).toString("hex");
      await seedWorks(tag);
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/sign-in$/);
      const raw = await request.get(path, { maxRedirects: 0 });
      expect(await raw.text()).not.toContain(tag);
    });
  }

  test("the show editor and a record page read no data and go to sign in", async ({ page, request }) => {
    const seeded = await seedShowForReview();
    const [workId] = await seedWorks(randomBytes(3).toString("hex"));
    for (const path of [`/admin/shows/${seeded.showId}/edit`, `/admin/works/${workId}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/sign-in$/);
      const raw = await request.get(path, { maxRedirects: 0 });
      expect(await raw.text()).not.toContain(seeded.summaries[0]);
    }
  });
});

test.describe("admin", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the home page links every admin page and shows recent changes", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 2, name: "Recent changes" })).toBeVisible();
    for (const name of ["Shows", "Works", "People", "Bands", "Places", "Lists", "Changes", "Users", "Agent tokens", "Import rules", "Design"]) {
      await expect(page.getByRole("main").getByRole("list").getByRole("link", { name, exact: true })).toBeVisible();
    }
    await checkPage(page);
  });

  test("the lists sort without a leading article and open a record page", async ({ page }) => {
    const tag = randomBytes(3).toString("hex");
    await seedWorks(tag);
    await page.goto(`/admin/works?q=${tag}`);
    await expect(page.getByRole("heading", { level: 1, name: "Works" })).toBeVisible();
    const names = () => page.locator("main li a.font-semibold").allTextContents();
    expect(await names()).toEqual([`An Apple Tune ${tag}`, `Wolf Song ${tag}`, `The Yak Song ${tag}`]);
    await page.getByLabel("Sort by").selectOption("name-desc");
    await expect(page).toHaveURL(/sort=name-desc/);
    await expect.poll(names).toEqual([`The Yak Song ${tag}`, `Wolf Song ${tag}`, `An Apple Tune ${tag}`]);
    await expect(page.getByRole("status")).toHaveText(/^3 works/);
    await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);

    // The search box narrows the list as the user types, keeps the sort, and writes both to the address.
    await page.getByRole("searchbox").fill(`Wolf Song ${tag}`);
    await expect(page).toHaveURL(new RegExp(`q=Wolf\\+Song\\+${tag}.*sort=name-desc|sort=name-desc.*q=`));
    await expect.poll(names).toEqual([`Wolf Song ${tag}`]);
    await expect(page.getByRole("status")).toHaveText(/^1 work\b/);
    await checkPage(page);

    await page.getByRole("link", { name: `Wolf Song ${tag}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Wolf Song ${tag}` })).toBeVisible();
    await checkPage(page);

    for (const path of ["/admin/people", "/admin/bands", "/admin/places"]) {
      await page.goto(path);
      await checkPage(page);
    }
  });

  test("the places list applies its kind choice on change, at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/admin/places");
    const kind = page.getByRole("combobox", { name: "Show", exact: true });
    await kind.selectOption("none");
    await expect(page).toHaveURL(/type=none/);
    await expect(page.getByRole("status")).toContainText("Page 1 of");
    await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);
    await checkPage(page);
  });

  test("unknown record IDs return HTTP 404", async ({ page }) => {
    for (const path of ["/admin/works/2000000000", "/admin/people/abc", "/admin/shows/2000000000/edit"]) {
      expect((await page.goto(path))?.status(), path).toBe(404);
    }
  });

  test("finds a show by search, edits its date and a segment, and both show on the Changes page", async ({ page }) => {
    const seeded = await seedShowForReview();
    await page.goto("/admin/shows");
    await page.getByLabel(/Search by date/).fill(seeded.placeName);
    await expect(page).toHaveURL(/q=/);
    await expect(page.getByRole("link", { name: /^Edit show 1980-11-14$/ })).toBeVisible();
    await checkPage(page);
    await page.getByRole("link", { name: /^Edit show 1980-11-14$/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(`^Edit Show 1980-11-14, ${seeded.placeName}`) })).toBeVisible();
    await checkPage(page);

    // The date: clear the day. The date stays a partial date, never day 1. Nothing saves yet.
    await page.getByLabel("Day", { exact: true }).fill("");
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toContainText("1 unsaved change");
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Save 1 change" })).toBeVisible();
    expect(await query(`SELECT 1 FROM shows WHERE id = $1 AND "dateDay" IS NULL`, [seeded.showId])).toHaveLength(0);

    // One segment: its summary and its extent (the aborted mark). The row shows a mark.
    await page.getByRole("button", { name: "More for segment 1", exact: true }).click();
    await page.getByRole("menuitem", { name: "Details" }).click();
    const form = page.getByRole("form", { name: "Edit segment 1" });
    const edited = `Edited in the editor ${seeded.placeName}.`;
    await form.getByLabel("Summary").fill(edited);
    // A spoken segment has no extent field: change the delivery first.
    await expect(form.getByLabel("Extent")).toHaveCount(0);
    await form.getByLabel("Delivery").selectOption("SUNG");
    await form.getByLabel("Extent").selectOption("ABORTED");
    await form.getByRole("button", { name: "Done with segment 1" }).click();
    await expect(page.getByText(edited, { exact: true })).toBeVisible();
    await expect(page.getByRole("article", { name: "segment 1" }).getByText("Changed", { exact: true })).toBeVisible();
    await expect(bar).toContainText("2 unsaved changes");
    expect(await query(`SELECT 1 FROM segments WHERE summary = $1`, [edited])).toHaveLength(0);

    // Review lists both changes with before and after. Save sends them as one changeset.
    await bar.getByRole("button", { name: "Review and save" }).click();
    const review = page.getByRole("region", { name: "Review the changes" });
    await expect(review).toContainText("The show");
    await expect(review).toContainText("Before: 1980-11-14");
    await expect(review).toContainText("After: 1980-11");
    await review.getByRole("button", { name: "Save 2 changes" }).click();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(`^Edit Show 1980-11, ${seeded.placeName}`) })).toBeVisible();
    await expect(bar).toContainText("No unsaved changes");
    await expect
      .poll(async () => (await query(`SELECT 1 FROM shows WHERE id = $1 AND "dateDay" IS NULL AND "dateMonth" = 11`, [seeded.showId])).length)
      .toBe(1);
    await expect
      .poll(async () => (await query(`SELECT 1 FROM segments WHERE summary = $1 AND extent = 'ABORTED'`, [edited])).length)
      .toBe(1);

    await page.goto("/admin/changes");
    const change = page.locator("details", { hasText: edited }).first();
    await expect(change).toBeVisible();
    await expect(change.locator("summary")).toContainText("Evidence: own knowledge");
    await change.locator("summary").click();
    await expect(change).toContainText(edited);
    await checkPage(page);
  });

  test("adds a set and a segment, moves it, and refuses a stale save with both versions", async ({ page, context }) => {
    const seeded = await seedShowForReview();
    const url = `/admin/shows/${seeded.showId}/edit`;
    await page.goto(url);
    const stale = await context.newPage();
    await stale.goto(url);
    // Both tabs read the draft kept in the browser when they start: wait until each one has started.
    for (const tab of [page, stale]) await expect(tab.getByRole("region", { name: "Unsaved changes" })).toBeVisible();

    await page.getByRole("button", { name: "Add the set" }).click();
    await expect(page.getByRole("heading", { level: 3, name: /^Set 2:/ })).toBeVisible();
    const add = page.getByRole("form", { name: "Add a segment to set 2" });
    await add.getByLabel("Delivery").selectOption("SPOKEN");
    const text = `A new spoken segment ${seeded.placeName}.`;
    const stored = async () => (await query(`SELECT 1 FROM segments WHERE summary = $1`, [text])).length;
    await add.getByLabel("Summary").fill(text);
    await add.getByRole("button", { name: "Add segment to set 2" }).click();
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    // The new rows carry a mark, and nothing is saved yet.
    await expect(page.getByRole("article", { name: "segment 1" }).filter({ hasText: text }).getByText("New", { exact: true })).toBeVisible();
    expect(await stored()).toBe(0);
    await checkPage(page);

    // Review: untick the segment. Only the set saves, and the segment stays in the draft.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toContainText("2 unsaved changes");
    await bar.getByRole("button", { name: "Review and save" }).click();
    const review = page.getByRole("region", { name: "Review the changes" });
    await review.getByRole("checkbox", { name: /Segment 1/ }).uncheck();
    await review.getByRole("button", { name: "Save 1 change" }).click();
    await expect(bar).toContainText("1 unsaved change");
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect.poll(async () => (await query(`SELECT 1 FROM sets WHERE "showId" = $1`, [seeded.showId])).length).toBe(2);
    expect(await stored()).toBe(0);
    // The set now exists, so the draft's segment saves straight from the bar.
    await bar.getByRole("button", { name: "Save 1 change" }).click();
    await expect(bar).toContainText("No unsaved changes");
    await expect.poll(stored).toBe(1);

    // The stale tab holds the old show version: a save from it writes nothing, and its draft stays.
    await stale.getByLabel("Billed as (what a flyer printed, if it differs)").fill("Stale flyer");
    await page.getByLabel("Billed as (what a flyer printed, if it differs)").fill("Fresh flyer");
    await bar.getByRole("button", { name: "Save 1 change" }).click();
    await expect(bar).toContainText("No unsaved changes");
    const staleBar = stale.getByRole("region", { name: "Unsaved changes" });
    await staleBar.getByRole("button", { name: "Save 1 change" }).click();
    await expect(stale.getByRole("alert").filter({ hasText: "changed since you opened it" })).toBeVisible();
    await expect(staleBar).toContainText("1 unsaved change");
    expect(await query(`SELECT 1 FROM shows WHERE id = $1 AND "billedAs" = 'Fresh flyer'`, [seeded.showId])).toHaveLength(1);
  });

  test("adds a note and an act to the bill", async ({ page }) => {
    const seeded = await seedShowForReview();
    await page.goto(`/admin/shows/${seeded.showId}/edit`);
    const note = page.getByRole("form", { name: "Add a note" });
    await note.getByLabel("Text of the new note").fill("A curator remark.");
    await note.getByRole("button", { name: "Add the note" }).click();
    await expect(page.getByLabel("Text of note 1")).toHaveValue("A curator remark.");

    const bill = page.getByRole("form", { name: "Add an act" });
    await bill.getByRole("button", { name: "Find act" }).click();
    // Search by name: an empty search lists the first bands by name, and other tests add bands too.
    await bill.getByRole("textbox", { name: /^Search .* by name$/ }).fill("Test Band");
    await bill.getByRole("button", { name: "Search", exact: true }).click();
    await bill.getByRole("button", { name: /^Use Test Band/ }).first().click();
    await bill.getByRole("button", { name: "Add to the bill" }).click();
    await expect(page.getByRole("heading", { level: 3, name: "Add an act" })).toBeVisible();
    // Both sit in the draft: nothing is saved yet.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toContainText("2 unsaved changes");
    expect(await query(`SELECT 1 FROM bill_entries WHERE "showId" = $1`, [seeded.showId])).toHaveLength(0);
    await checkPage(page);
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("region", { name: "Review the changes" }).getByRole("button", { name: "Save 2 changes" }).click();
    await expect(bar).toContainText("No unsaved changes");
    await expect.poll(async () => (await query(`SELECT 1 FROM bill_entries WHERE "showId" = $1`, [seeded.showId])).length).toBe(1);
    await expect(page.getByLabel("Text of note 1")).toHaveValue("A curator remark.");
  });

  test("keeps the draft when the page is left, and Discard clears it", async ({ page }) => {
    const seeded = await seedShowForReview();
    const url = `/admin/shows/${seeded.showId}/edit`;
    const flyer = page.getByLabel("Billed as (what a flyer printed, if it differs)");
    await page.goto(url);
    await flyer.fill("A kept flyer");
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("1 unsaved change");
    await page.goto("/admin/shows");
    await page.goto(url);
    await expect(flyer).toHaveValue("A kept flyer");
    await expect(page.getByText("A draft from an earlier visit is open.")).toBeVisible();
    expect(await query(`SELECT 1 FROM shows WHERE id = $1 AND "billedAs" IS NOT NULL`, [seeded.showId])).toHaveLength(0);
    await checkPage(page);

    await page.getByRole("button", { name: "Discard the draft" }).click();
    await expect(flyer).toHaveValue("");
    await expect(page.getByText("A draft from an earlier visit is open.")).toHaveCount(0);
    await page.goto(url);
    await expect(flyer).toHaveValue("");
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("No unsaved changes");

    // The bar's Discard asks first.
    await flyer.fill("Another flyer");
    await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Discard" }).click();
    await page.getByRole("button", { name: "Yes, discard 1 change" }).click();
    await expect(flyer).toHaveValue("");
  });

  test("a kept draft names what changed in the show since it began", async ({ page }) => {
    const seeded = await seedShowForReview();
    const url = `/admin/shows/${seeded.showId}/edit`;
    const flyer = page.getByLabel("Billed as (what a flyer printed, if it differs)");
    await page.goto(url);
    await flyer.fill("A kept flyer");
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("1 unsaved change");
    await page.goto("/admin/shows");
    await query(`UPDATE shows SET rev = rev + 1 WHERE id = $1`, [seeded.showId]);
    await page.goto(url);
    await expect(flyer).toHaveValue("A kept flyer");
    await expect(page.getByText("A draft from an earlier visit is open.")).toBeVisible();
    await expect(page.getByText("the show changed since this draft began")).toBeVisible();
  });

  test("a keyboard reaches and works the show form and a segment button", async ({ page }) => {
    const seeded = await seedShowForReview();
    await page.goto(`/admin/shows/${seeded.showId}/edit`);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Year").focus();
    const reached = async (name: RegExp | string, max = 40) => {
      for (let i = 0; i < max; i++) {
        await page.keyboard.press("Tab");
        const found = await page.evaluate((n) => {
          const el = document.activeElement as HTMLElement | null;
          const text = (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim();
          return new RegExp(n).test(text);
        }, typeof name === "string" ? name : name.source);
        if (found) return;
      }
      throw new Error(`Tab never reached ${name}`);
    };
    // Focus moves on through every field to a segment's menu button: Enter opens the menu, and
    // Enter on its first item (Details) opens the form.
    await reached("^More for segment 1$", 80);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Details" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("form", { name: "Edit segment 1" })).toBeVisible();
    // The form closes with its Done button, and no change was made.
    await reached("^Done with segment 1$", 40);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("form", { name: "Edit segment 1" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("No unsaved changes");
  });
});
