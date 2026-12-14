import type { BrowserContext, Page } from "@playwright/test";
import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { addShow, entity, freeDate, row, songWorkKind } from "../support/show-builder";

// HSA-434, HSA-526: the admin frame: the top bar. Smoke tests at the tablet project's size (1080 px),
// at 1180 px and at the desktop project's size: the top bar marks the current job on every page,
// Settings and Changes open from its menu, and its search box opens a record. The Changes count is
// in `admin-top-bar.test.tsx`, the jobs in `src/lib/admin-nav.test.ts`. Invented data only.

// HSA-502: `/admin` and `/admin/catalogue` forward to an index, and the top bar marks that index.
// Settings and Changes are in the menu: their pages mark no tab.
const PAGES: { path: string; job: string; inMenu?: boolean }[] = [
  { path: "/admin", job: "Shows" },
  { path: "/admin/shows", job: "Shows" },
  { path: "/admin/catalogue", job: "Songs" },
  { path: "/admin/works", job: "Songs" },
  { path: "/admin/places", job: "Places" },
  { path: "/admin/lists", job: "Settings", inMenu: true },
  { path: "/admin/changes", job: "Changes", inMenu: true },
  { path: "/admin/changes/pending", job: "Changes", inMenu: true },
  { path: "/admin/settings", job: "Settings", inMenu: true },
  { path: "/admin/users", job: "Settings", inMenu: true },
];

async function signIn(context: BrowserContext, baseURL: string | undefined) {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
}

const tabs = (page: Page) => page.getByRole("navigation", { name: "Admin", exact: true });
const menuButton = (page: Page) => page.getByRole("button", { name: /^Settings and Changes/ });

// HSA-498: an `sr-only` (absolute) child far down in a pane must not make the page taller than the window.
test("absolute content in a pane does not make the page scroll", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL);
  await page.goto("/admin/shows");
  await expect(tabs(page)).toBeVisible();
  await page.evaluate(() => {
    for (const pane of document.querySelectorAll("[aria-label=List], #record")) {
      const probe = document.createElement("span");
      probe.className = "sr-only";
      probe.style.top = "6000px";
      probe.textContent = "probe";
      pane.appendChild(probe);
    }
  });
  const heights = await page.evaluate(() => ({ document: document.documentElement.scrollHeight, window: window.innerHeight }));
  expect(heights.document).toBeLessThanOrEqual(heights.window);
});

async function expectTopBarMarks(page: Page) {
  for (const { path, job, inMenu } of PAGES) {
    await page.goto(path);
    await expect(tabs(page)).toBeVisible();
    // The top bar is one line of 56 px across the window: no rail beside the page.
    const bar = (await page.locator("header").filter({ has: tabs(page) }).boundingBox())!;
    expect(bar.height).toBeLessThanOrEqual(57);
    expect(bar.x).toBe(0);
    if (inMenu) {
      await expect(tabs(page).locator("[aria-current=page]")).toHaveCount(0);
      await menuButton(page).click();
      await expect(page.getByRole("menuitem", { name: job })).toHaveAttribute("aria-current", "page");
      await page.keyboard.press("Escape");
    } else {
      // The current job's tab is marked, and only that one.
      await expect(tabs(page).locator("[aria-current=page]")).toHaveCount(1);
      await expect(tabs(page).getByRole("link", { name: job, exact: true })).toHaveAttribute("aria-current", "page");
    }
  }
}

test("the top bar marks the current job on every admin page", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL);
  await expectTopBarMarks(page);
});

test.describe("at 1180 px", () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test("the top bar marks the current job on every admin page", async ({ page, context, baseURL }) => {
    await signIn(context, baseURL);
    await expectTopBarMarks(page);
  });
});

test("Settings and Changes open from the top bar's menu, with who is signed in", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL);
  await page.goto("/admin/shows");
  await menuButton(page).click();
  await expect(page.getByText(/^Signed in as /)).toBeVisible();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  await menuButton(page).click();
  await page.getByRole("menuitem", { name: /^Changes/ }).click();
  await expect(page).toHaveURL(/\/admin\/changes$/);
});

test("the search box finds a song, a person and a show date, and Enter opens the record", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL);
  const tag = Math.random().toString(36).slice(2, 8);
  const workId = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [workId, `Topbar Tune ${tag}`, `topbar-tune-${tag}`, await songWorkKind()]);
  const personId = await entity("PERSON");
  await row("people", ["id", "name", "key", "slug"], [personId, `Quill Searchwright ${tag}`, `quill-${tag}`, `quill-${tag}`]);
  const date = await freeDate();
  const iso = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
  const showId = await addShow({ slug: iso, year: date.year, month: date.month, day: date.day });

  await page.goto("/admin/shows");
  const box = page.getByRole("search", { name: "Archive" }).getByRole("combobox", { name: "Search the archive" });
  const matches = page.getByRole("listbox", { name: "Matches" });

  await box.fill(`topbar tune ${tag}`);
  await expect(matches.getByRole("option", { name: `Topbar Tune ${tag}` })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/admin/works/${workId}$`));

  await box.fill(`searchwright ${tag}`);
  await expect(matches.getByRole("option", { name: `Quill Searchwright ${tag}` })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/admin/people/${personId}$`));

  await box.fill(iso);
  await expect(matches.getByRole("option")).toHaveCount(1);
  await expect(matches.getByText("Shows", { exact: true })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/admin/shows/${showId}$`));
});

// HSA-526 review: the matches hang over the record pane's sticky header. A real click on a match
// proves that nothing paints over the list: Playwright refuses a click that another element takes.
test("on a show page and a song page, a click on a search match opens its record", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL);
  const tag = Math.random().toString(36).slice(2, 8);
  const workId = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [workId, `Overlay Tune ${tag}`, `overlay-tune-${tag}`, await songWorkKind()]);
  const personId = await entity("PERSON");
  await row("people", ["id", "name", "key", "slug"], [personId, `Pia Clickwright ${tag}`, `pia-${tag}`, `pia-${tag}`]);
  const date = await freeDate();
  const iso = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
  const showId = await addShow({ slug: iso, year: date.year, month: date.month, day: date.day });

  const box = page.getByRole("search", { name: "Archive" }).getByRole("combobox", { name: "Search the archive" });
  const matches = page.getByRole("listbox", { name: "Matches" });
  const record = page.getByRole("main", { name: "Record" });

  async function clickMatch(query: string, name: string) {
    // Wait for the record, so its header is in place under the matches.
    await expect(record.getByText("Loading…")).toHaveCount(0);
    await expect(record.getByRole("heading").first()).toBeVisible();
    await box.fill(query);
    const option = matches.getByRole("option", { name });
    await expect(option).toBeVisible();
    // The list hangs into the record pane, where the record's header is.
    const list = (await matches.boundingBox())!;
    const pane = (await record.boundingBox())!;
    expect(list.y + list.height).toBeGreaterThan(pane.y);
    await option.click();
  }

  // From a show page to a song.
  await page.goto(`/admin/shows/${showId}`);
  await clickMatch(`overlay tune ${tag}`, `Overlay Tune ${tag}`);
  await expect(page).toHaveURL(new RegExp(`/admin/works/${workId}$`));

  // From the song page to a person.
  await clickMatch(`clickwright ${tag}`, `Pia Clickwright ${tag}`);
  await expect(page).toHaveURL(new RegExp(`/admin/people/${personId}$`));
});
