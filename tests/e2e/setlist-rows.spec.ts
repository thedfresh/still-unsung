import AxeBuilder from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function entity(kind: string): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]))[0].id;
}

/** An invented work, with other names and variants when given. */
async function work(kindId: number, title: string, extra: { otherNames?: string[]; variants?: string[] } = {}): Promise<number> {
  const id = await entity("WORK");
  await query(`INSERT INTO works (id, title, "workKindId", "otherNames", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, title, kindId, extra.otherNames ?? []]);
  if (extra.variants?.length) {
    const versionId = await entity("VERSION");
    await query(`INSERT INTO versions (id, "workId", name, "updatedAt") VALUES ($1, $2, 'Studio', now())`, [versionId, id]);
    for (const name of extra.variants) {
      const variantId = await entity("VARIANT");
      await query(`INSERT INTO variants (id, "versionId", name, "updatedAt") VALUES ($1, $2, $3, now())`, [variantId, versionId, name]);
    }
  }
  return id;
}

/** An invented show with one empty set. */
async function seedEmptyShow(tag: string) {
  const showId = await entity("SHOW");
  await query(`INSERT INTO shows (id, "dateYear", "dateMonth", "dateDay", "updatedAt") VALUES ($1, 1980, 2, 4, now())`, [showId]);
  const setTypeId = (await query<{ id: number }>(`INSERT INTO set_types (name, "displayName") VALUES ($1, 'First set') RETURNING id`, [`type ${tag}`]))[0].id;
  const setId = await entity("SET");
  await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [setId, showId, setTypeId]);
  const kindId = (await query<{ id: number }>(`INSERT INTO work_kinds (name) VALUES ($1) RETURNING id`, [`Song ${tag}`]))[0].id;
  return { showId, setId, kindId };
}

test.describe("setlist rows", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  const title = (page: Page, n: number) => page.getByRole("combobox", { name: `Title of segment ${n}`, exact: false }).first();
  const rowCount = (page: Page) => page.locator("main li[id^='segment-']").count();

  test("enters a setlist from the keyboard: suggestions, keys, new work, talk and unknown song", async ({ page }) => {
    const tag = randomBytes(3).toString("hex");
    const { showId, setId, kindId } = await seedEmptyShow(tag);
    const alpha = await work(kindId, `Alpha Tune ${tag}`);
    const bravo = await work(kindId, `Bravo Ballad ${tag}`, { otherNames: [`Bravo Cafe ${tag}`] });
    const charlie = await work(kindId, `Charlie Waltz ${tag}`, { variants: [`Charlie Slow ${tag}`] });
    const delta = await work(kindId, `Délta & Zulu ${tag}`);
    await work(kindId, `Echo ${tag} Reprise`);
    const echoSong = await work(kindId, `Echo ${tag} Song`);
    const foxtrot = await work(kindId, `Foxtrot ${tag}`);

    await page.goto(`/admin/shows/${showId}/edit`);
    const key = (name: string) => page.keyboard.press(name);

    // Keyboard only from here: focus the add button, press Enter, then type.
    await page.getByRole("button", { name: "Add a row to set 1" }).focus();
    await key("Enter");
    await expect(title(page, 1)).toBeFocused();

    // 1. A work by its title. Enter picks it and goes to a new row.
    await page.keyboard.type(`alpha tune ${tag}`);
    await expect(page.getByRole("option", { name: new RegExp(`^Alpha Tune ${tag}`) })).toBeVisible();
    await key("Enter");
    await expect(title(page, 1)).toHaveValue(`Alpha Tune ${tag}`);
    await expect(title(page, 2)).toBeFocused();

    // 2. A work by another name.
    await page.keyboard.type(`bravo cafe ${tag}`);
    await expect(page.getByRole("option", { name: /Also called: Bravo Cafe/ })).toBeVisible();
    await key("Enter");
    await expect(title(page, 2)).toHaveValue(`Bravo Ballad ${tag}`);

    // 3. A work by a variant name, and ">" marks the segue.
    await page.keyboard.type(`charlie slow ${tag}`);
    await expect(page.getByRole("option", { name: new RegExp(`^Charlie Waltz ${tag}`) })).toBeVisible();
    await key("Shift+Period");
    await expect(title(page, 3)).toHaveValue(`Charlie Waltz ${tag}`);
    await expect(page.getByRole("button", { name: /^Segue: segment 3/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("segue-bar").nth(2)).toHaveClass(/bg-gold-darker/);
    await expect(page.getByTestId("segue-bar").nth(3)).toHaveClass(/bg-gold-darker/);

    // 4. Accents and "&" are ignored.
    await page.keyboard.type(`delta zulu ${tag}`);
    await expect(page.getByRole("option", { name: new RegExp(`^Délta & Zulu ${tag}`) })).toBeVisible();
    await key("Enter");
    await expect(title(page, 4)).toHaveValue(`Délta & Zulu ${tag}`);

    // 5. Two suggestions: the arrow keys move through them.
    await page.keyboard.type(`echo ${tag}`);
    const options = page.getByRole("listbox").getByRole("option");
    await expect(options).toHaveCount(2);
    await expect(options.first()).toContainText("Reprise");
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await key("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(options.nth(1)).toContainText("Song");
    await key("ArrowUp");
    await key("ArrowDown");
    await key("Enter");
    await expect(title(page, 5)).toHaveValue(`Echo ${tag} Song`);

    // 6. Escape closes the suggestions. Leaving the exact title picks the work.
    await page.keyboard.type(`foxtrot ${tag}`);
    await expect(page.getByRole("listbox")).toBeVisible();
    await key("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await key("Tab");
    await expect(title(page, 6)).toHaveValue(`Foxtrot ${tag}`);
    await expect(page.getByRole("article", { name: `segment 6 Foxtrot ${tag}` })).toBeVisible();
    await page.keyboard.press("Shift+Tab");
    await key("Enter");
    await expect(title(page, 7)).toBeFocused();

    // 7. Backspace in an empty row removes it and goes back one row.
    expect(await rowCount(page)).toBe(7);
    await key("Backspace");
    await expect.poll(() => rowCount(page)).toBe(6);
    await expect(title(page, 6)).toBeFocused();
    await key("Enter");
    await expect(title(page, 7)).toBeFocused();

    // 8. Shift+Enter adds a row above. Type talk in it: not in the catalogue, so choose Talk.
    await key("Shift+Enter");
    await expect.poll(() => rowCount(page)).toBe(8);
    await expect(title(page, 7)).toBeFocused();
    await page.keyboard.type(`Banter about the tape ${tag}`);
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await key("Enter");
    await expect(page.getByRole("button", { name: /^New work from the title of segment 7/ })).toBeFocused();
    await expect(page.getByText("Not in the catalogue")).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await key("Tab");
    await key("Enter");
    await expect(title(page, 7)).toHaveValue("Talk");
    await expect(title(page, 7)).toBeFocused();
    await key("Enter");
    await expect(title(page, 8)).toBeFocused();

    // 9. Unknown song, then a new work, each chosen with the keyboard.
    await page.keyboard.type(`Blues nobody knows ${tag}`);
    await key("Enter");
    await expect(page.getByRole("button", { name: /^New work from the title of segment 8/ })).toBeFocused();
    await key("Tab");
    await key("Tab");
    await key("Enter");
    await expect(title(page, 8)).toHaveValue("Unknown song");
    await key("Enter");
    await expect(title(page, 9)).toBeFocused();
    await page.keyboard.type(`Brand New Tune ${tag}`);
    await key("Enter");
    await expect(page.getByRole("button", { name: /^New work from the title of segment 9/ })).toBeFocused();
    await key("Enter");
    await expect(title(page, 9)).toHaveValue(`Brand New Tune ${tag}`);
    await expect(page.getByRole("article", { name: `segment 9 Brand New Tune ${tag}` })).toBeVisible();
    await key("Enter");
    await expect(title(page, 10)).toBeFocused();

    // Nothing is stored yet. The blank last row saves nothing: the draft has 9 changes.
    expect(await query(`SELECT 1 FROM segments WHERE "setId" = $1`, [setId])).toHaveLength(0);
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar).toContainText("9 unsaved changes");
    await bar.getByRole("button", { name: "Review and save" }).click();
    const review = page.getByRole("region", { name: "Review the changes" });
    await expect(review).toContainText("Brand New Tune");
    await expect(review).toContainText("(new work)");
    await review.getByRole("button", { name: "Save 9 changes" }).click();
    await expect(bar).toContainText("No unsaved changes");

    const stored = await query<{ workId: number | null; delivery: string | null; joinsNext: string; summary: string | null; title: string | null }>(
      `SELECT s."workId", s.delivery, s."joinsNext", s.summary, w.title FROM segments s LEFT JOIN works w ON w.id = s."workId" WHERE s."setId" = $1 ORDER BY s."sortKey"`,
      [setId],
    );
    expect(stored.map((s) => s.workId)).toEqual([alpha, bravo, charlie, delta, echoSong, foxtrot, null, null, stored[8].workId]);
    expect(stored[2].joinsNext).toBe("RUNS_INTO");
    expect(stored[6]).toMatchObject({ delivery: "SPOKEN", summary: `Banter about the tape ${tag}` });
    expect(stored[7]).toMatchObject({ delivery: null, summary: `Blues nobody knows ${tag}` });
    expect(stored[8].title).toBe(`Brand New Tune ${tag}`);
    expect(await query(`SELECT 1 FROM works WHERE title = $1`, [`Brand New Tune ${tag}`])).toHaveLength(1);
    await expect(title(page, 9)).toHaveValue(`Brand New Tune ${tag}`);
  });

  for (const [label, width, height] of [["phone", 375, 800], ["tablet", 768, 1024]] as const) {
    test(`shows chips and the lyrics line only where they apply, at ${label} width`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const tag = randomBytes(3).toString("hex");
      const { showId, setId, kindId } = await seedEmptyShow(tag);
      const first = await work(kindId, `Golf Tune ${tag}`);
      const second = await work(kindId, `Hotel Song ${tag}`);
      const make = async (workId: number, sortKey: string, extra: string, values: unknown[] = []) => {
        const id = await entity("SEGMENT");
        await query(`INSERT INTO segments (id, "setId", "sortKey", "workId", "updatedAt"${extra}) VALUES ($1, $2, $3, $4, now()${values.map((_, i) => `, $${i + 5}`).join("")})`, [id, setId, sortKey, workId, ...values]);
        return id;
      };
      const plain = await make(first, "a", "");
      const marked = await make(second, "b", `, extent, "cutAtStart", "hasGaps", delivery`, ["PARTIAL", true, true, "PLAYED"]);
      expect(plain).not.toBe(marked);
      const passageId = await entity("PASSAGE");
      await query(`INSERT INTO passages (id, "workId", kind, label, "updatedAt") VALUES ($1, $2, 'FIXED', $3, now())`, [passageId, second, `verse two ${tag}`]);
      const portionId = await entity("PORTION_ENTRY");
      await query(`INSERT INTO portion_entries (id, "segmentId", position, "passageId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [portionId, marked, passageId]);

      await page.goto(`/admin/shows/${showId}/edit`);
      const plainRow = page.getByRole("article", { name: `segment 1 Golf Tune ${tag}` });
      const markedRow = page.getByRole("article", { name: `segment 2 Hotel Song ${tag}` });
      await expect(plainRow).toBeVisible();
      await expect(plainRow.getByRole("list", { name: /^Facts of/ })).toHaveCount(0);
      await expect(plainRow).not.toContainText("Passages:");
      await expect(markedRow.getByRole("list", { name: /^Facts of/ }).getByRole("listitem")).toHaveText(["played, no words", "partial", "cut at start", "gaps"]);
      await expect(markedRow).toContainText(`Passages: verse two ${tag}`);
      await expect(markedRow.getByRole("link", { name: /Lyrics/ })).toHaveCount(0);
      expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(await query(`SELECT 1 FROM segments WHERE "setId" = $1`, [setId])).toHaveLength(2);
    });
  }
});
