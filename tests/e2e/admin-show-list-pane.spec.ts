import { randomBytes } from "node:crypto";
import { expectCleanPage } from "../support/clean-page";
import { ADMIN_SIZES } from "../support/admin-sizes";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity } from "../support/show-builder";

// HSA-439: below 1800 px, with a show open, the list folds to a strip of 44 px that opens it over
// the editor. This layout check stays in the browser (HSA-470). The fold's behavior and the rows
// are component tests (pane-fold.test.tsx, show-list-pane.test.tsx). Invented data only.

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

for (const size of ADMIN_SIZES.filter((s) => s.width < 1800)) {
  test.describe(`the show list pane at ${size.width}×${size.height} (HSA-439)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test.beforeEach(async ({ context, baseURL }, testInfo) => {
      // The admin browser tests run on the tablet project only (docs/TESTING.md); the test sets its own size.
      test.skip(testInfo.project.name !== "tablet", "The admin browser tests run on the tablet project.");
      const admin = await seedSignedInUser("ADMIN");
      await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    });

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
    });
  });
}
