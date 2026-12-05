import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-230: cite one fact in the show editor: a cite mark beside each fact, and "Cite" in each
// row's menu. Invented data only. The editor is for desktop widths.

async function seedCite() {
  const tag = randomBytes(4).toString("hex");
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, `Ember ${tag}`, await songWorkKind()]);
  const source = await entity("SOURCE");
  await row("sources", ["id", "key", "title"], [source, `flyer-${tag}`, `Flyer ${tag}`]);
  const showId = await addShow({ slug: `cite-${tag}`, year: 1983, month: 6, day: 11 });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { setId, segmentIds } = await addSetlist(showId, setType, [{ workId: work }]);
  // The place of the show is already cited.
  await query(`INSERT INTO citations ("entityId", aspect, "sourceId", place, "updatedAt") VALUES ($1, 'SHOW_PLACE', $2, 'front', now())`, [showId, source]);
  return { tag, showId, setId, segmentId: segmentIds[0], source, title: `Flyer ${tag}`, row: `segment 1 Ember ${tag}` };
}

test.describe("citing one fact in the show editor (HSA-230)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The show editor is for desktop widths.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("cites a show fact, a set fact and a row fact from its menu, and saves them with the draft", async ({ page }) => {
    const seeded = await seedCite();
    await page.goto(`/admin/shows/${seeded.showId}`);

    /** The cite mark of one fact, cited or not: "Cite the date of the show", "Cited 1: the date of the show". */
    const mark = (what: string) => page.getByRole("button", { name: new RegExp(`^Cite(d \\d+:)? ${what}$`) });

    // A cited fact shows a filled mark; hovering lists its sources.
    const place = mark("the place of the show");
    await expect(place).toHaveText("Cited 1");
    await expect(place).toHaveAccessibleDescription(`Sources of the place of the show: source "${seeded.title}", at front`);
    await place.hover();
    await expect(page.getByRole("tooltip")).toBeVisible();

    /** Open a mark's form (or use an open one), find the source by its title, and add the citation. */
    const citeWith = async (form: ReturnType<typeof page.getByRole>, what: string, where = "") => {
      await form.getByRole("button", { name: "Find source" }).click();
      await form.getByRole("textbox", { name: "Search source by name" }).fill(seeded.title);
      await form.getByRole("button", { name: "Search", exact: true }).click();
      await form.getByRole("button", { name: `Use ${seeded.title}` }).click();
      if (where) await form.getByRole("textbox", { name: "Where in it: page, track or time (optional)" }).fill(where);
      await form.getByRole("button", { name: `Add the citation of ${what}` }).click();
    };

    // The date of the show. The draft's evidence is own knowledge, so the form finds a source.
    const date = mark("the date of the show");
    await expect(date).toHaveText("Cite");
    await date.click();
    const dateForm = page.getByRole("group", { name: "Cite the date of the show" });
    await expect(dateForm.getByText("The draft's evidence is your own knowledge.", { exact: false })).toBeVisible();
    await citeWith(dateForm, "the date of the show", "p. 2");
    await expect(dateForm.getByRole("list", { name: "Citations of the date of the show" })).toContainText(`source "${seeded.title}", at p. 2`);
    await expectCleanPage(page);
    await page.keyboard.press("Escape");
    await expect(date).toHaveText("Cited 1");
    await expect(date).toBeFocused();

    // The set type of set 1, in the set's header.
    await mark("the set type of set 1").click();
    await citeWith(page.getByRole("group", { name: "Cite the set type of set 1" }), "the set type of set 1");
    await page.keyboard.press("Escape");

    // "Cite" in the row's menu: who sang, without opening the row.
    await page.getByRole("button", { name: `More for ${seeded.row}` }).click();
    await page.getByRole("menuitem", { name: "Cite" }).click();
    const rowCite = page.getByRole("region", { name: `Citations of ${seeded.row}` });
    await rowCite.getByRole("combobox", { name: `Fact of ${seeded.row} to cite` }).selectOption({ label: "who sang" });
    await citeWith(rowCite.getByRole("group", { name: `Cite who sang of ${seeded.row}` }), `who sang of ${seeded.row}`);
    await rowCite.getByRole("button", { name: `Close the citations of ${seeded.row}` }).click();

    // Each citation is one change; a citation added and removed again is none.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("3 unsaved changes")).toBeVisible();
    await place.click();
    await page.getByRole("button", { name: `Remove the citation source "${seeded.title}", at front` }).click();
    await expect(bar.getByText("4 unsaved changes")).toBeVisible();
    await page.getByRole("button", { name: `Keep the citation source "${seeded.title}", at front` }).click();
    await expect(bar.getByText("3 unsaved changes")).toBeVisible();
    await page.keyboard.press("Escape");

    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 3 changes" }).click();
    await expect
      .poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM citations WHERE "sourceId" = $1`, [seeded.source]))[0].n)
      .toBe(4);
    const stored = await query<{ entityId: number; aspect: string; place: string | null }>(`SELECT "entityId", aspect::text AS aspect, place FROM citations WHERE "sourceId" = $1 ORDER BY id`, [seeded.source]);
    expect(stored).toEqual([
      { entityId: seeded.showId, aspect: "SHOW_PLACE", place: "front" },
      { entityId: seeded.showId, aspect: "SHOW_DATE", place: "p. 2" },
      { entityId: seeded.setId, aspect: "SET_TYPE", place: null },
      { entityId: seeded.segmentId, aspect: "SEGMENT_VOCALS", place: null },
    ]);
  });

  test("cites a bill row and a lineup entry on their own record, and shows one already cited (HSA-346)", async ({ page }) => {
    const seeded = await seedCite();
    const { tag } = seeded;
    const band = await entity("BAND");
    await row("bands", ["id", "name"], [band, `Opener ${tag}`]);
    const billId = await entity("BILL_ENTRY");
    await row("bill_entries", ["id", "showId", "actBandId", "role", "position"], [billId, seeded.showId, band, "OPENER", 1]);
    const people: number[] = [];
    for (const name of [`Ann ${tag}`, `Ben ${tag}`]) {
      const id = await entity("PERSON");
      await row("people", ["id", "name", "key"], [id, name, `guest-${name.replace(" ", "-")}`]);
      people.push(id);
    }
    const showEntry = await entity("LINEUP_ENTRY");
    await row("lineup_entries", ["id", "showId", "personId"], [showEntry, seeded.showId, people[0]]);
    const setEntry = await entity("LINEUP_ENTRY");
    await row("lineup_entries", ["id", "setId", "personId"], [setEntry, seeded.setId, people[1]]);
    // The show's guest is already cited, as the import or the MCP tools store it.
    await query(`INSERT INTO citations ("entityId", aspect, "sourceId", "updatedAt") VALUES ($1, 'SHOW_LINEUP', $2, now())`, [showEntry, seeded.source]);
    await page.goto(`/admin/shows/${seeded.showId}`);

    const mark = (what: string) => page.getByRole("button", { name: new RegExp(`^Cite(d \\d+:)? ${what}$`) });
    const citeWith = async (what: string) => {
      await mark(what).click();
      const form = page.getByRole("group", { name: `Cite ${what}` });
      await form.getByRole("button", { name: "Find source" }).click();
      await form.getByRole("textbox", { name: "Search source by name" }).fill(seeded.title);
      await form.getByRole("button", { name: "Search", exact: true }).click();
      await form.getByRole("button", { name: `Use ${seeded.title}` }).click();
      await form.getByRole("button", { name: `Add the citation of ${what}` }).click();
      await page.keyboard.press("Escape");
      await expect(mark(what)).toHaveText("Cited 1");
    };

    // The bill has no show-level mark: each row cites itself. "Billed as" still cites the show.
    await expect(mark("the billing of the show \\(the bill\\)")).toHaveCount(0);
    await expect(mark("the billing of the show \\(billed as\\)")).toHaveCount(1);
    // The stored citation of the show's guest shows on the guest's own mark.
    await expect(mark(`the lineup of Ann ${tag} at the show`)).toHaveText("Cited 1");

    await citeWith(`the billing of Opener ${tag} on the bill`);
    await page.getByText("Someone for this whole set").click();
    await expect(mark("the lineup of set 1")).toHaveText("Cite");
    await citeWith(`the lineup of Ben ${tag} at set 1`);
    await expectCleanPage(page);

    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 2 changes" }).click();
    await expect
      .poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM citations WHERE "sourceId" = $1`, [seeded.source]))[0].n)
      .toBe(4);
    const stored = await query<{ entityId: number; aspect: string }>(`SELECT "entityId", aspect::text AS aspect FROM citations WHERE "sourceId" = $1 AND "entityId" <> $2 ORDER BY id`, [seeded.source, seeded.showId]);
    expect(stored).toEqual([
      { entityId: showEntry, aspect: "SHOW_LINEUP" },
      { entityId: billId, aspect: "SHOW_BILLING" },
      { entityId: setEntry, aspect: "SHOW_LINEUP" },
    ]);
  });
});
