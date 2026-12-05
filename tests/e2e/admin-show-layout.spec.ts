import { randomBytes } from "node:crypto";
import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-349: the show editor's three columns and one-line setlist rows, on a 1440 × 900 screen.
// Invented data only.

const ROWS = 32;

async function seedLongShow(longLegacy = false) {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const works: number[] = [];
  for (let i = 1; i <= ROWS; i += 1) {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, `Layout song ${i} ${tag}`, kind]);
    works.push(id);
  }
  const showId = await addShow({ slug: `layout-${tag}`, year: 1982, month: 5, day: 9 });
  if (longLegacy) {
    const raw = Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of the old entry`).join("\n");
    await query(`UPDATE shows SET "legacyData" = $1 WHERE id = $2`, [JSON.stringify({ rawData: raw }), showId]);
  }
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { segmentIds } = await addSetlist(showId, setType, works.map((workId) => ({ workId })));
  return { showId, tag, segmentIds };
}

test.describe("the show editor's layout (HSA-349)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The three columns are for desktop widths.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("shows the first row without scrolling, keeps closed rows 36 px tall, and scrolls each column on its own", async ({ page }) => {
    const seeded = await seedLongShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const first = `segment 1 Layout song 1 ${seeded.tag}`;
    const rows = page.getByRole("article", { name: /^segment \d+ Layout song/ });
    await expect(rows).toHaveCount(ROWS);

    // The first row is on the first screen: no scroll has happened.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const box = await page.getByRole("article", { name: first }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(900);

    // Every closed row is one line of 36 px (±2).
    const heights = await rows.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
    for (const height of heights) expect(Math.abs(height - 36)).toBeLessThanOrEqual(2);

    // The top bar holds the save; the show's facts and the old site sit beside the setlist.
    await expect(page.getByRole("region", { name: "Unsaved changes" }).getByText("No unsaved changes")).toBeInViewport();
    const date = page.getByRole("textbox", { name: "Date", exact: true });
    await expect(date).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Old site" })).toHaveAttribute("aria-selected", "true");

    // The setlist scrolls on its own: the last row comes into view and the show's facts stay.
    const last = page.getByRole("article", { name: new RegExp(`^segment ${ROWS} `) });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(date).toBeInViewport();

    // Keyboard: Tab from the title field reaches the row's controls in order, with the same names.
    const second = `segment 2 Layout song 2 ${seeded.tag}`;
    await page.getByRole("combobox", { name: `Title of ${second}` }).focus();
    const names: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      names.push(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? ""));
    }
    expect(names).toEqual([`Segue: ${second} runs into the next segment`, `Move up ${second}`, `Move down ${second}`, `Delete ${second}`, `More for ${second}`, `Details of ${second}`]);

    // The opened row opens in place, in four bands. The details scroll in their own box, and the
    // row's line stays in view above them.
    await page.keyboard.press("Enter");
    const details = page.getByRole("region", { name: `Details of ${second}` });
    for (const band of ["What", "How", "Who", "Words & notes"]) await expect(details.getByRole("group", { name: band, exact: true })).toBeVisible();
    expect(await details.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await details.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect(details.getByRole("button", { name: `Close the details of ${second}` })).toBeInViewport();
    await expect(page.getByRole("combobox", { name: `Title of ${second}` })).toBeInViewport();

    // The rail's other tab: the public page.
    await page.getByRole("tab", { name: "Public page" }).click();
    await expect(page.getByRole("link", { name: /^Open the public page/ })).toBeVisible();
    await expectCleanPage(page);
  });

  test("fits the setlist on the first screen: no window scroll, at least 15 rows, a pitch of 40 px, and an opened row's line kept at the top", async ({ page }) => {
    const seeded = await seedLongShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const rows = page.getByRole("article", { name: /^segment \d+ Layout song/ });
    await expect(rows).toHaveCount(ROWS);

    // The window does not scroll: the three columns have the whole height under the header and top bar.
    const page_ = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }));
    expect(page_.scroll).toBeLessThanOrEqual(page_.view);

    // The insert "+" takes no height: the row pitch is the row's own height.
    const column = page.locator("[data-column='setlist']");
    const colBox = (await column.boundingBox())!;
    const boxes = await rows.evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })));
    for (let i = 1; i < boxes.length; i += 1) expect(boxes[i].top - boxes[i - 1].top).toBeLessThanOrEqual(40);
    const whole = boxes.filter((b) => b.top >= colBox.y && b.bottom <= colBox.y + colBox.height);
    expect(whole.length).toBeGreaterThanOrEqual(15);

    // The "+" keeps its name and keyboard reach, and shows on focus.
    const insert = page.getByRole("button", { name: `Insert a row before segment 3 Layout song 3 ${seeded.tag}` });
    await insert.focus();
    await expect(insert).toBeFocused();
    await expect(insert).toHaveCSS("opacity", "1");

    // The set's header is one short line before row 1.
    const firstTop = boxes[0].top - colBox.y;
    expect(firstTop).toBeLessThanOrEqual(220);

    // Opening a mid-list row puts its line at the top of the setlist column.
    const mid = `segment 16 Layout song 16 ${seeded.tag}`;
    await page.getByRole("button", { name: `Details of ${mid}` }).click();
    await expect(page.getByRole("region", { name: `Details of ${mid}` })).toBeVisible();
    await expect.poll(async () => {
      const line = (await page.getByRole("combobox", { name: `Title of ${mid}` }).boundingBox())!;
      const box = (await column.boundingBox())!;
      return line.y >= box.y && line.y + line.height <= box.y + box.height;
    }).toBe(true);
    await expectCleanPage(page);
  });

  test("keeps the window still when the old site's entry is long, on load and after opening a mid-list row", async ({ page }) => {
    const seeded = await seedLongShow(true);
    await page.goto(`/admin/shows/${seeded.showId}`);
    await expect(page.getByRole("article", { name: /^segment \d+ Layout song/ })).toHaveCount(ROWS);
    await expect(page.getByText("Line 120 of the old entry", { exact: false })).toHaveCount(1);
    // Nothing scrolls the window or the page frame, and the rail scrolls inside its column.
    const still = () =>
      page.evaluate(() => {
        const main = document.querySelector("main")!;
        const rail = document.querySelector("[role=tabpanel]")!.parentElement!.parentElement!;
        return {
          doc: document.documentElement.scrollHeight - window.innerHeight,
          y: window.scrollY,
          main: main.scrollHeight - main.clientHeight,
          mainTop: main.scrollTop,
          railScrolls: rail.scrollHeight > rail.clientHeight,
          railBottom: rail.getBoundingClientRect().bottom,
          view: window.innerHeight,
        };
      });
    const before = await still();
    expect(before.doc).toBeLessThanOrEqual(0);
    expect(before.main).toBeLessThanOrEqual(0);
    expect(before.railScrolls).toBe(true);
    expect(before.railBottom).toBeLessThanOrEqual(before.view);

    const mid = `segment 16 Layout song 16 ${seeded.tag}`;
    await page.getByRole("button", { name: `Details of ${mid}` }).click();
    await expect(page.getByRole("region", { name: `Details of ${mid}` })).toBeVisible();
    const after = await still();
    expect(after.y).toBe(0);
    expect(after.mainTop).toBe(0);
    expect(after.doc).toBeLessThanOrEqual(0);
    expect(after.main).toBeLessThanOrEqual(0);
    await expect(page.getByRole("tab", { name: "Old site" })).toBeInViewport();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport();
  });

  test("keeps an opened row and the show's facts compact: one line per fact, small controls, the first screen (HSA-361)", async ({ page }) => {
    const seeded = await seedLongShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    await expect(page.getByRole("article", { name: /^segment \d+ Layout song/ })).toHaveCount(ROWS);

    // The show's facts down to Status are on the first screen, with no scroll.
    const facts = page.getByRole("region", { name: "The show", exact: true });
    const status = facts.getByRole("combobox", { name: "Status", exact: true });
    await expect(status).toBeInViewport();
    const statusBox = (await status.boundingBox())!;
    expect(statusBox.y + statusBox.height).toBeLessThanOrEqual(900);
    // How sure sits on its value's line, and a cite mark at the end of its fact's line.
    const sameLine = async (a: import("@playwright/test").Locator, b: import("@playwright/test").Locator) => {
      const [x, y] = [(await a.boundingBox())!, (await b.boundingBox())!];
      expect(Math.abs(x.y + x.height / 2 - (y.y + y.height / 2))).toBeLessThanOrEqual(6);
    };
    await sameLine(facts.getByRole("textbox", { name: "Date", exact: true }), facts.getByRole("button", { name: "Cite the date of the show" }));
    const time = facts.getByRole("textbox", { name: /^Scheduled time/ });
    await time.fill("20:30");
    await sameLine(time, facts.getByRole("combobox", { name: "How sure is the time" }));
    await time.fill("");

    // The opened row: its line, the work, the versions and a default "how" fit in 420 px.
    const name = `segment 2 Layout song 2 ${seeded.tag}`;
    await page.getByRole("button", { name: `Details of ${name}` }).click();
    const details = page.getByRole("region", { name: `Details of ${name}` });
    const how = details.getByRole("group", { name: "How", exact: true });
    await expect(how).toBeVisible();
    const top = (await page.getByRole("article", { name }).boundingBox())!.y;
    const howBox = (await how.boundingBox())!;
    expect(howBox.y + howBox.height - top).toBeLessThanOrEqual(420);

    // The work's title is its link; Find work, how sure and the cite mark share its line.
    const what = details.getByRole("region", { name: `What ${name} is` });
    const workLink = what.getByRole("link", { name: `Layout song 2 ${seeded.tag}` });
    await sameLine(workLink, what.getByRole("button", { name: "Find work" }));
    await sameLine(workLink, what.getByRole("combobox", { name: "How sure of the work" }));
    await sameLine(workLink, what.getByRole("button", { name: /^Cite which song it is/ }));
    await sameLine(what.getByRole("button", { name: "Find words from" }), what.getByRole("button", { name: "Find tune from" }));
    await sameLine(what.getByRole("combobox", { name: "Version of the words" }), what.getByRole("combobox", { name: "Version of the tune" }));

    // Compact controls: 32 px tall and sized to their content, never under the 24 px target.
    const sure = (await what.getByRole("combobox", { name: "How sure of the work" }).boundingBox())!;
    expect(Math.abs(sure.height - 32)).toBeLessThanOrEqual(2);
    expect(sure.width).toBeLessThanOrEqual(130);
    const version = (await what.getByRole("combobox", { name: "Version of the words" }).boundingBox())!;
    expect(version.width).toBeLessThanOrEqual(222);
    for (const target of [what.getByRole("button", { name: "Find work" }), what.getByRole("button", { name: /^Cite which song it is/ })]) {
      const box = (await target.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(24);
    }

    // Each choice group is a row of 32 px buttons, still a radio group with its name. Each fits
    // one line at 1440 px: the delivery labels are short (HSA-350).
    const played = details.getByRole("region", { name: `How ${name} was played` });
    await expect(played.getByRole("radiogroup", { name: "Delivery" }).getByRole("radio", { name: "Work default (sung)" })).toBeChecked();
    for (const group of ["Delivery", "Extent", "After this row"]) {
      const radios = played.getByRole("radiogroup", { name: group }).getByRole("radio");
      await expect(radios.first()).toBeChecked();
      const boxes = await radios.evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), height: r.height })));      for (const box of boxes) expect(Math.abs(box.height - 32)).toBeLessThanOrEqual(2);
      expect(new Set(boxes.map((box) => box.top)).size, `${group} on one line`).toBe(1);
    }
    // Keyboard: an arrow key moves the choice, and the focus is visible on the button.
    const extent = played.getByRole("radiogroup", { name: "Extent" });
    await extent.getByRole("radio", { name: "Complete" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(extent.getByRole("radio", { name: "Partial" })).toBeChecked();
    const ring = await extent.getByRole("radio", { name: "Partial" }).evaluate((el) => getComputedStyle(el.parentElement!).outlineStyle);
    expect(ring).toBe("solid");
    await expectCleanPage(page);
  });

  test("opens a cite form in the flow, inside its column, with its button in view, and opens the Stored facts tab", async ({ page }) => {
    const seeded = await seedLongShow();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const inside = async (form: import("@playwright/test").Locator, column: string) => {
      const box = (await form.boundingBox())!;
      const col = (await page.locator(`[data-column='${column}']`).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(col.x);
      expect(box.x + box.width).toBeLessThanOrEqual(col.x + col.width + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(col.y);
      expect(box.y + box.height).toBeLessThanOrEqual(col.y + col.height);
    };
    const add = (form: import("@playwright/test").Locator) => form.getByRole("button", { name: /^Add the citation of / });

    // A left-column cite: the date's form is on its own line inside the 300 px column.
    await page.getByRole("button", { name: "Cite the date of the show" }).click();
    const dateForm = page.getByRole("group", { name: "Cite the date of the show" });
    await expect(dateForm).toBeVisible();
    await dateForm.scrollIntoViewIfNeeded();
    await inside(dateForm, "facts");
    await expect(add(dateForm)).toBeInViewport();
    await inside(add(dateForm), "facts");
    await page.keyboard.press("Escape");

    // A row cite, from the row's menu, in the setlist column.
    const name = `segment 3 Layout song 3 ${seeded.tag}`;
    await page.getByRole("button", { name: `More for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Cite" }).click();
    const rowCite = page.getByRole("region", { name: `Citations of ${name}` });
    await expect(rowCite).toBeVisible();
    await rowCite.scrollIntoViewIfNeeded();
    await inside(rowCite, "setlist");
    await expect(add(rowCite)).toBeInViewport();
    await inside(add(rowCite), "setlist");

    // The "+" strip no longer covers a row's edge: the button sits in the gutter, left of every row.
    const plus = (await page.getByRole("button", { name: `Insert a row before segment 5 Layout song 5 ${seeded.tag}` }).boundingBox())!;
    const rowBox = (await page.getByRole("article", { name: `segment 5 Layout song 5 ${seeded.tag}` }).boundingBox())!;
    expect(plus.x + plus.width).toBeLessThanOrEqual(rowBox.x);

    // The rail's third tab opens.
    await page.getByRole("tab", { name: "Stored facts" }).click();
    await expect(page.getByRole("tab", { name: "Stored facts" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Facts kept elsewhere" })).toBeVisible();
  });
});
