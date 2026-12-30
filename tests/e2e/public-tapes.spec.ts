import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { checkPage } from "../support/public-page";
import { addShow, entity, freeDate, listValue, row } from "../support/show-builder";

// "Hunter on tape" (HSA-666) in the browser: each view at phone, tablet and desktop widths, the
// tabs with a keyboard, and the shared show row: an early show's date on one line, every cell in
// line with the row's first line. Invented data.

/** An early and a late show on one date, the early one with a recording of a long name and a taper. */
async function seedTapes(): Promise<{ slug: string; item: string }> {
  const tag = randomBytes(4).toString("hex");
  const date = await freeDate();
  const day = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
  const slug = `${day}-early-${tag}`;
  const early = await addShow({ slug, ...date, orderOnDate: 1, timeLabel: "Early", scheduledTime: "19:00" });
  await addShow({ slug: `${day}-late-${tag}`, ...date, orderOnDate: 2, timeLabel: "Late", scheduledTime: "22:00" });
  const taper = await entity("PERSON");
  await row("people", ["id", "name", "key", "slug"], [taper, `Invented Taper ${tag}`, `invented-taper-${tag}`, `invented-taper-${tag}`]);
  const recording = await entity("RECORDING");
  await row("recordings", ["id", "showId", "recordingTypeId", "taperId"], [recording, early, await listValue("recording_types", "name", "SBD"), taper]);
  const archive = await listValue("link_systems", "name", "Live Music Archive", { purpose: "LISTEN", urlTemplate: "https://archive.org/details/{value}" });
  const item = `rh${day}.early.invented-long-item-name.${tag}.sbd.flac16`;
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [recording, archive, item]);
  return { slug, item };
}

test.describe("Hunter on tape", () => {
  test("has one h1, no violations and no sideways scroll, in every view", async ({ page }) => {
    await seedTapes();
    for (const path of ["/tapes", "/tapes?view=setlist", "/tapes?view=none"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hunter on tape");
      await checkPage(page, path);
    }
  });

  test("the tabs work with a keyboard", async ({ page }) => {
    await page.goto("/tapes");
    const tabs = page.getByRole("navigation", { name: "Views of the page" });
    await expect(tabs.getByRole("link", { name: /^Recordings/ })).toHaveAttribute("aria-current", "page");
    await tabs.getByRole("link", { name: /^Setlist, no recording/ }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/tapes\?view=setlist$/);
    await expect(tabs.getByRole("link", { name: /^Setlist, no recording/ })).toHaveAttribute("aria-current", "page");
  });

  test("an early show's date stays on one line, and its cells and recording line up with the row's first line", async ({ page }) => {
    const { slug, item } = await seedTapes();
    await page.goto("/tapes");
    const showRow = page.locator("li.show-row", { has: page.locator(`a[href="/shows/${slug}"]`) });
    await expect(showRow).toContainText("(Early)");
    const date = showRow.locator(".row-date");
    const place = showRow.locator(".row-place");
    const [dateBox, placeBox] = [await date.boundingBox(), await place.boundingBox()];
    const lineHeight = await date.evaluate((cell) => parseFloat(getComputedStyle(cell).lineHeight));
    // One line: the date cell is no taller than its line.
    expect(dateBox!.height).toBeLessThanOrEqual(lineHeight + 1);
    // From 768 px up the place shares the date's line; below that it is the line below.
    if (page.viewportSize()!.width >= 768) expect(Math.abs(placeBox!.y - dateBox!.y)).toBeLessThanOrEqual(4);
    const link = showRow.getByRole("link", { name: new RegExp(item.replaceAll(".", "\\.")) });
    await expect(link).toBeVisible();
    await expect(showRow).toContainText(`taped by Invented Taper`);
    // The recording's line starts in line with the place at every width where they share a line.
    const line = await showRow.locator(".row-recordings").boundingBox();
    if (page.viewportSize()!.width >= 768) expect(Math.abs(line!.x - placeBox!.x)).toBeLessThanOrEqual(1);
  });
});
