import { randomBytes } from "node:crypto";
import { expectCleanPage } from "../support/clean-page";
import { ADMIN_SIZES, signInAdminAtSize } from "../support/admin-sizes";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { entity } from "../support/show-builder";

// HSA-439: the show list in the list pane beside the record. A tap on a row opens the show; the
// row has no Edit, Place or Public page button. Below 1800 px, with a show open, the list folds to
// a strip of 44 px that opens it over the editor. Invented data only.

/** Three shows on three days in a far year of their own, so a search by the year finds only them. */
async function seedShows() {
  const tag = randomBytes(4).toString("hex");
  // The year comes from the first show's id, which no other test holds: two tests running at once
  // never seed the same year (a random year did, now and then).
  const firstId = await entity("SHOW");
  const year = 3000 + (firstId % 6000);
  const showType = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]))[0].id;
  const setType = (await query<{ id: number }>(`INSERT INTO set_types (name, "displayName") VALUES ($1, 'First set') RETURNING id`, [`set type ${tag}`]))[0].id;
  const show = async (day: number) => {
    const id = day === 1 ? firstId : await entity("SHOW");
    await query(`INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "showTypeId", "updatedAt") VALUES ($1, $2, $3, 1, $4, $5, now())`, [id, `pane-${tag}-${day}`, year, day, showType]);
    const setId = await entity("SET");
    await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "updatedAt") VALUES ($1, $2, 1, $3, now())`, [setId, id, setType]);
    return id;
  };
  const first = await show(1);
  const second = await show(2);
  const third = await show(3);
  return { year, first, second, third };
}

for (const size of ADMIN_SIZES) {
  test.describe(`the show list pane at ${size.width}×${size.height} (HSA-439)`, () => {
    signInAdminAtSize(size);

    test("a tap on a row opens the show in the record pane; rows have no buttons", async ({ page }) => {
      const seeded = await seedShows();
      await page.goto(`/admin/shows?q=${seeded.year}`);
      const list = page.getByRole("complementary", { name: "List" });
      await expect(list.getByRole("searchbox")).toHaveValue(String(seeded.year));
      await expect(list.getByRole("listitem")).toHaveCount(3);
      await expect(page.getByRole("link", { name: /^Edit show / })).toHaveCount(0);
      await expect(page.getByRole("link", { name: /^Public page of show / })).toHaveCount(0);
      await expect(page.getByRole("main").getByText("Pick a show from the list")).toBeVisible();
      await expectCleanPage(page);

      await list.evaluate((el) => el.setAttribute("data-same-node", "yes"));
      await list.getByRole("link", { name: `${seeded.year}-01-02` }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.second}\\?q=${seeded.year}`));
      await expect(page.getByRole("heading", { level: 1, name: /Edit/ })).toBeVisible();
      await expect(list).toHaveAttribute("data-same-node", "yes");
      await expectCleanPage(page);
    });

    if (size.width < 1800) {
      test("with a show open, the list is a strip of 44 px that opens and closes the list", async ({ page }) => {
        const seeded = await seedShows();
        await page.goto(`/admin/shows/${seeded.second}?q=${seeded.year}`);
        const list = page.getByRole("complementary", { name: "List" });
        const width = (await list.boundingBox())!.width;
        expect(width).toBeGreaterThanOrEqual(43);
        expect(width).toBeLessThanOrEqual(46);
        await expect(list.getByRole("searchbox")).toBeHidden();

        const open = list.getByRole("button", { name: "Show the list" });
        expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(43);
        // The button fits the strip: it does not spill into the editor.
        expect((await open.boundingBox())!.width).toBeLessThanOrEqual(width);
        await open.click();
        await expect(list.getByRole("searchbox")).toBeVisible();
        await expect(list.getByRole("link", { name: `${seeded.year}-01-03` })).toBeVisible();
        await expectCleanPage(page);

        await list.getByRole("button", { name: "Hide the list" }).click();
        await expect(list.getByRole("searchbox")).toBeHidden();

        // A pick from the open list opens that show and folds the list again.
        await list.getByRole("button", { name: "Show the list" }).click();
        await list.getByRole("link", { name: `${seeded.year}-01-03` }).click();
        await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.third}`));
        await expect(list.getByRole("searchbox")).toBeHidden();
      });

      test("the open list lies over the top bar; Escape and a click on the editor close it; a row pick moves the focus to the record", async ({ page }) => {
        const seeded = await seedShows();
        await page.goto(`/admin/shows/${seeded.second}?q=${seeded.year}`);
        const list = page.getByRole("complementary", { name: "List" });
        const toggle = list.getByRole("button", { name: "Show the list" });
        await toggle.click();
        // The top bar of the editor does not paint over the list's first controls.
        for (const target of [list.getByRole("link", { name: "+ New show" }), list.getByRole("searchbox")]) {
          const box = (await target.boundingBox())!;
          const onTop = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("aside")?.getAttribute("aria-label"), {
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
          });
          expect(onTop).toBe("List");
        }

        await page.keyboard.press("Escape");
        await expect(list.getByRole("searchbox")).toBeHidden();
        await expect(toggle).toBeFocused();

        await toggle.click();
        await page.mouse.click(size.width - 20, size.height / 2);
        await expect(list.getByRole("searchbox")).toBeHidden();

        await toggle.click();
        await list.getByRole("link", { name: `${seeded.year}-01-03` }).click();
        await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.third}`));
        await expect(page.getByRole("main", { name: "Record" })).toBeFocused();
      });
    } else {
      test("with a show open, the list stays open beside it and has no strip button", async ({ page }) => {
        const seeded = await seedShows();
        await page.goto(`/admin/shows/${seeded.second}?q=${seeded.year}`);
        const list = page.getByRole("complementary", { name: "List" });
        await expect(list.getByRole("searchbox")).toBeVisible();
        await expect(list.getByRole("button", { name: "Show the list" })).toBeHidden();
        await expect(list.getByRole("link", { name: `${seeded.year}-01-02` })).toHaveAttribute("aria-current", "page");
      });
    }

    test("picking a show keeps an unsaved draft, as the next link does", async ({ page }) => {
      const seeded = await seedShows();
      await page.goto(`/admin/shows/${seeded.second}?q=${seeded.year}`);
      const list = page.getByRole("complementary", { name: "List" });
      await page.getByRole("button", { name: "Add a row to set 1" }).click();
      await page.getByRole("combobox", { name: /^Title of segment/ }).first().fill("Pane song");
      if (size.width < 1800) await list.getByRole("button", { name: "Show the list" }).click();
      await list.getByRole("link", { name: `${seeded.year}-01-01` }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/shows/${seeded.first}`));

      await page.goto(`/admin/shows/${seeded.second}`);
      await expect(page.getByText("A draft from an earlier visit is open.", { exact: false })).toBeVisible();
      await expect(page.getByRole("combobox", { name: /^Title of segment/ })).toHaveCount(1);
    });
  });
}
