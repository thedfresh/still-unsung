import { randomBytes } from "node:crypto";
import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { seedPublicShow } from "../support/public-show-seed";
import { addSegment, addSet, addShow, entity, row, songWorkKind, testSetType } from "../support/show-builder";

// Desktop only (playwright.config.ts): the layout tests set their own widths, 390 px and 1440 px,
// and the band colours do not depend on the width.

/**
 * Two invented earlier shows of the fixture's band: one plays the song, one plays another song.
 * The fixture show then has a gap of 1 for the song, so a Gap cell shows a number.
 */
async function addPlaysBefore(slug: string, title: string): Promise<void> {
  const [{ bandId }] = await query<{ bandId: number | null }>(`SELECT "bandId" FROM shows WHERE slug = $1`, [slug]);
  const [{ id: workId }] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [title]);
  const other = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [other, `Other ${slug}`, await songWorkKind()]);
  const setType = await testSetType(slug.split("-").pop()!);
  for (const [year, work] of [[1970, workId], [1971, other]] as const) {
    const showId = await addShow({ slug: `${year}-gap-${slug}`, year, month: 3, day: 3, bandId });
    const setId = await addSet(showId, setType);
    await addSegment(setId, "a", { workId: work });
  }
}

/**
 * The six band themes and their bar colours from globals.css: the 6 px bar (the hero's top border)
 * and the second line (`band-bar2`, an inset shadow just inside it).
 */
const THEMES = [
  { theme: "robert-hunter", slug: "robert-hunter", hunter: true, bar: "rgb(169, 133, 56)", bar2: "rgb(169, 133, 56)" },
  { theme: "roadhog", slug: "roadhog", hunter: true, bar: "rgb(178, 134, 19)", bar2: "rgb(178, 134, 19)" },
  { theme: "comfort", slug: "comfort", hunter: true, bar: "rgb(107, 142, 35)", bar2: "rgb(90, 122, 30)" },
  { theme: "dinosaurs", slug: "dinosaurs", hunter: true, bar: "rgb(123, 44, 191)", bar2: "rgb(0, 152, 179)" },
  { theme: "ad-hoc", slug: null, hunter: true, bar: "rgb(125, 90, 128)", bar2: "rgb(74, 56, 80)" },
  { theme: "guest-appearances", slug: null, hunter: false, bar: "rgb(71, 85, 105)", bar2: "rgb(30, 41, 59)" },
] as const;

/** A public band with this slug: the one that exists, or a new invented one. A null slug makes a band with a random slug. */
async function themedBand(slug: string | null, hunter: boolean, tag: string): Promise<number> {
  const own = slug ?? `test-theme-band-${tag}`;
  const found = await query<{ id: number }>(`SELECT id FROM bands WHERE slug = $1`, [own]);
  if (found.length > 0) return found[0].id;
  const id = await entity("BAND");
  await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, `Test Theme Band ${tag}`, own, hunter]);
  return id;
}

test.describe("public show page at two widths", () => {
  test("Compact: at 390 px the cards come after Performance notes and before Show notes; at 1440 px they sit beside the setlist", async ({ page }) => {
    const fixture = await seedPublicShow();
    const top = async (name: string) => (await page.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!;
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/shows/${fixture.slug}`);
    const narrow = { notes: await top("Performance notes"), stats: await top("Statistics"), showNotes: await top("Show notes"), talk: await top("Stage talk") };
    expect(narrow.notes.y).toBeLessThan(narrow.stats.y);
    expect(narrow.stats.y).toBeLessThan(narrow.showNotes.y);
    expect(narrow.showNotes.y).toBeLessThan(narrow.talk.y);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/shows/${fixture.slug}`);
    const [setlist, stats, showNotes] = [await top("Setlist"), await top("Statistics"), await top("Show notes")];
    expect(stats.x).toBeGreaterThan(setlist.x + setlist.width);
    expect(stats.y).toBeLessThan(showNotes.y);
    expect(showNotes.x).toBe(setlist.x);
  });

  test("Complete: the segment table is as wide as the page column at 1440 px; at 390 px every row is a block and nothing scrolls sideways", async ({ page }) => {
    const fixture = await seedPublicShow();
    await addPlaysBefore(fixture.slug, fixture.workTitles.alpha);
    const path = `/shows/${fixture.slug}?view=complete`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const table = page.locator("[data-segment-table] table").first();
    // Wait for the streamed body before measuring the column.
    await expect(table.getByRole("columnheader")).toHaveText(["No.", "What", "Who and what", "Gap", "Notes"]);
    const column = await page.locator("[data-show-body]").evaluate((el) => {
      const style = getComputedStyle(el);
      return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    });
    const box = (await table.boundingBox())!;
    expect(column).toBeGreaterThan(1000);
    // The table's card border takes one pixel on each side.
    expect(Math.abs(box.width - column)).toBeLessThanOrEqual(2);
    // The cards sit below the table, not beside it.
    const whoPlayed = (await page.getByRole("heading", { level: 2, name: "Who played", exact: true }).boundingBox())!;
    expect(whoPlayed.y).toBeGreaterThan(box.y + box.height);

    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(path);
    const displays = await page.locator("[data-segment-table] tbody tr").evaluateAll((rows) => rows.map((row) => getComputedStyle(row).display));
    expect(displays.length).toBeGreaterThan(0);
    expect(new Set(displays)).toEqual(new Set(["block"]));
    // A row with no gap shows no "Gap:" label: its empty cell is hidden (HSA-384).
    const gaps = await page
      .locator('[data-segment-table] tbody td[data-label="Gap"]')
      .evaluateAll((cells) => cells.map((cell) => ({ empty: (cell.textContent ?? "").trim() === "", display: getComputedStyle(cell).display })));
    expect(gaps.some((cell) => cell.empty)).toBe(true);
    expect(gaps.filter((cell) => cell.empty).every((cell) => cell.display === "none")).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // A Gap cell is a bare number or a first-play label: no "Gap:" and no "shows" (HSA-418).
    const words = await page.locator('[data-segment-table] tbody td[data-label="Gap"]').evaluateAll((cells) => cells.map((cell) => (cell.textContent ?? "").trim()).filter((text) => text !== ""));
    expect(words.some((text) => /^\d+$/.test(text))).toBe(true);
    for (const text of words) expect(text).toMatch(/^(\d+|First documented performance|Only documented performance|Last documented performance|Comeback)$/);
  });

  test("each of the six band themes shows its bar colour, and its second line inside the bar", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    for (const [index, theme] of THEMES.entries()) {
      const slug = `1982-01-${String(index + 10).padStart(2, "0")}-theme-${tag}`;
      await addShow({ slug, year: 1982, month: 1, day: index + 10, bandId: await themedBand(theme.slug, theme.hunter, `${tag}-${index}`) });
      await page.goto(`/shows/${slug}`);
      const hero = page.locator("[data-band-hero]");
      await expect(hero, theme.theme).toHaveClass(new RegExp(`\\bband-${theme.theme}\\b`));
      const style = await hero.evaluate((node) => {
        const css = getComputedStyle(node);
        return { color: css.borderTopColor, width: css.borderTopWidth, shadow: css.boxShadow };
      });
      expect(style.width, theme.theme).toBe("6px");
      expect(style.color, theme.theme).toBe(theme.bar);
      expect(style.shadow, theme.theme).toContain(`${theme.bar2} 0px 2px 0px 0px inset`);
    }
  });
});
