import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, row, songWorkKind, testSetType } from "../support/show-builder";
import { closeRail } from "../support/show-editor-rail";

// HSA-230: cite one fact in the show editor: a cite mark beside each fact, and "Cite" in each
// row's menu. Invented data only. The editor is for desktop and tablet landscape; these tests run
// at tablet and desktop widths.

async function seedCite() {
  const tag = randomBytes(4).toString("hex");
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, `Ember ${tag}`, await songWorkKind()]);
  const source = await entity("SOURCE");
  await row("sources", ["id", "key", "title"], [source, `flyer-${tag}`, `Flyer ${tag}`]);
  const showId = await addShow({ slug: `cite-${tag}`, year: 1983, month: 6, day: 11 });
  const setType = await testSetType(tag);
  const { setId, segmentIds } = await addSetlist(showId, setType, [{ workId: work }]);
  // The place of the show is already cited.
  await query(`INSERT INTO citations ("entityId", aspect, "sourceId", place, "updatedAt") VALUES ($1, 'SHOW_PLACE', $2, 'front', now())`, [showId, source]);
  return { tag, showId, setId, segmentId: segmentIds[0], source, title: `Flyer ${tag}`, row: `segment 1 Ember ${tag}` };
}

type Page = import("@playwright/test").Page;

/** The cite mark of one fact, by its plain words, cited or not: "Cite the setlist of the show", "Cited 1: …". */
const markOf = (page: Page, what: string) => page.getByRole("button", { name: new RegExp(`^Cite(d \\d+:)? ${what.replace(/[()]/g, "\\$&")}$`) });

/** Cite a fact from its mark with the source `title`. `context` tells two marks of one fact apart; the form does not name it. */
async function citeFromMark(page: Page, title: string, what: string, context?: string) {
  const mark = markOf(page, context ? `${what} (${context})` : what);
  await expect(mark).toHaveText("Cite");
  await mark.click();
  const form = page.getByRole("group", { name: `Cite ${what}` });
  await form.getByRole("button", { name: "Find source" }).click();
  await form.getByRole("combobox", { name: "Search source by name" }).fill(title);
  await form.getByRole("option", { name: title, exact: true }).click();
  await form.getByRole("button", { name: `Add the citation of ${what}` }).click();
  await page.keyboard.press("Escape");
  await expect(mark).toHaveText("Cited 1");
}

/** Save `changes` changes of the draft, and wait until the source supports `total` citations. */
async function saveCitations(page: Page, changes: number, source: number, total: number) {
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await bar.getByRole("button", { name: "Review and save" }).click();
  await page.getByRole("button", { name: `Save ${changes} changes` }).click();
  await expect.poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM citations WHERE "sourceId" = $1`, [source]))[0].n).toBe(total);
}

test.describe("citing one fact in the show editor (HSA-230)", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("cites a show fact, a set fact and a row fact from its menu, and saves them with the draft", async ({ page }, testInfo) => {
    const seeded = await seedCite();
    await page.goto(`/admin/shows/${seeded.showId}`);

    /** The cite mark of one fact, cited or not: "Cite the date of the show", "Cited 1: the date of the show". */
    const mark = (what: string) => page.getByRole("button", { name: new RegExp(`^Cite(d \\d+:)? ${what}$`) });

    // A cited fact shows a filled mark; hovering lists its sources where the device can hover. A touch
    // screen cannot hover: there, focus from the keyboard lists them, and a tap opens the form.
    const place = mark("the place of the show");
    await expect(place).toHaveText("Cited 1");
    await expect(place).toHaveAccessibleDescription(`Sources of the place of the show: source "${seeded.title}", at front`);
    const canHover = await page.evaluate(() => window.matchMedia("(hover: hover)").matches);
    expect(canHover).toBe(testInfo.project.name === "desktop");
    if (canHover) await place.hover();
    else await place.focus();
    await expect(page.getByRole("tooltip")).toBeVisible();

    /** Open a mark's form (or use an open one), find the source by its title, and add the citation. */
    const citeWith = async (form: ReturnType<typeof page.getByRole>, what: string, where = "") => {
      await form.getByRole("button", { name: "Find source" }).click();
      await form.getByRole("combobox", { name: "Search source by name" }).fill(seeded.title);
      await form.getByRole("option", { name: seeded.title, exact: true }).click();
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

    // "Cite the whole row…" in the row's menu, then who sang, without opening the row.
    await page.getByRole("button", { name: `More for ${seeded.row}` }).click();
    await page.getByRole("menuitem", { name: "Cite the whole row…" }).click();
    const rowCite = page.getByRole("region", { name: `Citations of ${seeded.row}` });
    await rowCite.getByRole("combobox", { name: `Fact of ${seeded.row} to cite` }).selectOption({ label: "who sang" });
    await citeWith(rowCite.getByRole("group", { name: `Cite the vocals of ${seeded.row}` }), `the vocals of ${seeded.row}`);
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

  test("the full cite form: a recording, a contributor only and a source, on the whole show, set and row; an edit; and the ⋯ menus (HSA-355)", async ({ page, context }) => {
    const seeded = await seedCite();
    const { tag } = seeded;
    const recording = await entity("RECORDING");
    await row("recordings", ["id", "showId"], [recording, seeded.showId]);
    const taper = await entity("PERSON");
    await row("people", ["id", "name", "key"], [taper, `Taper ${tag}`, `taper-${tag}`]);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`/admin/shows/${seeded.showId}`);

    // The Show ⋯ in the top bar: copy the reference, then cite the whole show from a recording, with every field.
    await page.getByRole("button", { name: "More for the show" }).click();
    await page.getByRole("menuitem", { name: `Copy reference: Show cite-${tag} · ID ${seeded.showId}` }).click();
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
    await page.getByRole("button", { name: "More for the show" }).click();
    await page.getByRole("menuitem", { name: "Cite the whole show…" }).click();
    const showForm = page.getByRole("group", { name: "Cite the whole of the show" });
    await expect(page.getByRole("region", { name: "Citations of the show" })).toBeFocused();
    await showForm.getByRole("radio", { name: "Recording" }).check();
    await showForm.getByRole("combobox", { name: "Recording of this show" }).selectOption({ label: `recording #${recording}` });
    await showForm.getByRole("textbox", { name: "Where in it: page, track or time (optional)" }).fill("4:12");
    await showForm.getByLabel("Cited on (optional)").fill("2026-12-04");
    await showForm.getByRole("textbox", { name: "Excerpt, private: the sentence as written (optional)" }).fill("tape cuts at 4:12");
    await showForm.getByRole("textbox", { name: "How strong is it? A note (optional)" }).fill("clear on the tape");
    await showForm.getByRole("button", { name: "Add the citation of the whole of the show" }).click();
    const showList = showForm.getByRole("list", { name: "Citations of the whole of the show" });
    await expect(showList).toContainText(`recording #${recording}, at 4:12 (clear on the tape)`);
    await expect(showList).toContainText("Cited on 2026-12-04");
    await expect(showList).toContainText('Excerpt (private): "tape cuts at 4:12"');
    await expectCleanPage(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "More for the show" })).toBeFocused();

    // The set ⋯: the moves and delete are there; cite the whole set from a contributor only.
    await page.getByRole("button", { name: "More for set 1" }).click();
    await expect(page.getByRole("menuitem", { name: "Delete set…" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Cite the whole set…" }).click();
    const setForm = page.getByRole("group", { name: "Cite the whole of set 1" });
    await setForm.getByRole("radio", { name: "Contributor only" }).check();
    await setForm.getByRole("button", { name: "Find contributor" }).click();
    await setForm.getByRole("combobox", { name: "Search contributor by name" }).fill(`Taper ${tag}`);
    await setForm.getByRole("option", { name: `Taper ${tag}`, exact: true }).click();
    await setForm.getByRole("button", { name: "Add the citation of the whole of set 1" }).click();
    await expect(setForm.getByRole("list", { name: "Citations of the whole of set 1" })).toContainText(`contributor Taper ${tag}`);
    await page.getByRole("button", { name: "Close the citations of set 1" }).click();
    // "Changes to this set" opens the History tab of the rail on the set (HSA-357).
    await page.getByRole("button", { name: "More for set 1" }).click();
    await page.getByRole("menuitem", { name: "Changes to this set" }).click();
    await expect(page.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Only changes to set 1.")).toBeVisible();
    // On the tablet the History tab opens in a drawer over the setlist: close it to reach the rows.
    await closeRail(page);

    // The row ⋯: cite the whole row from a source found by its title.
    await page.getByRole("button", { name: `More for ${seeded.row}` }).click();
    await page.getByRole("menuitem", { name: "Cite the whole row…" }).click();
    const rowForm = page.getByRole("group", { name: `Cite the whole of ${seeded.row}` });
    await rowForm.getByRole("button", { name: "Find source" }).click();
    await rowForm.getByRole("combobox", { name: "Search source by name" }).fill(seeded.title);
    await rowForm.getByRole("option", { name: seeded.title, exact: true }).click();
    await rowForm.getByRole("button", { name: `Add the citation of the whole of ${seeded.row}` }).click();
    await page.getByRole("button", { name: `Close the citations of ${seeded.row}` }).click();

    // Edit the stored citation of the place: a new place and a date, the same source.
    await markOf(page, "the place of the show").click();
    const placeForm = page.getByRole("group", { name: "Cite the place of the show" });
    await placeForm.getByRole("button", { name: `Edit the citation source "${seeded.title}", at front` }).click();
    await placeForm.getByRole("textbox", { name: "Where in it: page, track or time (optional)" }).fill("back");
    await placeForm.getByLabel("Cited on (optional)").fill("2026-11-30");
    await placeForm.getByRole("button", { name: "Save the citation of the place of the show" }).click();
    await expect(placeForm.getByRole("list", { name: "Citations of the place of the show" })).toContainText(`source "${seeded.title}", at back`);
    await page.keyboard.press("Escape");

    // The review lists the four changes, and the save stores them.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("4 unsaved changes")).toBeVisible();
    await bar.getByRole("button", { name: "Review and save" }).click();
    for (const title of ["Citation of the whole of the show New", "Citation of the whole of set 1 New", `Citation of the whole of "Ember ${tag}" (set 1) New`, "Citation of the place of the show Changed"]) {
      await expect(page.getByRole("checkbox", { name: title })).toBeChecked();
    }
    await page.getByRole("button", { name: "Save 4 changes" }).click();
    type Stored = { entityId: number; aspect: string | null; sourceId: number | null; recordingId: number | null; contributorId: number | null; place: string | null; citedOn: string | null; excerpt: string | null; note: string | null };
    const read = () =>
      query<Stored>(
        `SELECT "entityId", aspect::text AS aspect, "sourceId", "recordingId", "contributorId", place, to_char("citedOn", 'YYYY-MM-DD') AS "citedOn", excerpt, note FROM citations WHERE "entityId" IN ($1, $2, $3) ORDER BY id`,
        [seeded.showId, seeded.setId, seeded.segmentId],
      );
    await expect.poll(async () => (await read()).length).toBe(4);
    const none = { sourceId: null, recordingId: null, contributorId: null, place: null, citedOn: null, excerpt: null, note: null };
    expect(await read()).toEqual([
      { ...none, entityId: seeded.showId, aspect: "SHOW_PLACE", sourceId: seeded.source, place: "back", citedOn: "2026-11-30" },
      { ...none, entityId: seeded.showId, aspect: null, recordingId: recording, place: "4:12", citedOn: "2026-12-04", excerpt: "tape cuts at 4:12", note: "clear on the tape" },
      { ...none, entityId: seeded.setId, aspect: null, contributorId: taper },
      { ...none, entityId: seeded.segmentId, aspect: null, sourceId: seeded.source },
    ]);
  });

  test("cites the setlist and the bill from their headings, on the show, and shows each filled (HSA-350)", async ({ page }) => {
    const seeded = await seedCite();
    await page.goto(`/admin/shows/${seeded.showId}`);

    // The setlist line sits above set 1, in the centre column.
    const setlist = markOf(page, "the setlist of the show");
    const set1 = page.getByRole("heading", { name: /First set/ }).first();
    expect((await setlist.boundingBox())!.y).toBeLessThan((await set1.boundingBox())!.y);
    await citeFromMark(page, seeded.title, "the setlist of the show");
    await citeFromMark(page, seeded.title, "the billing of the show", "the bill");
    // "Billed as" is the same fact of the same record: its mark fills too.
    await expect(markOf(page, "the billing of the show (billed as)")).toHaveText("Cited 1");
    await expectCleanPage(page);

    await saveCitations(page, 2, seeded.source, 3);
    const stored = await query<{ entityId: number; aspect: string }>(`SELECT "entityId", aspect::text AS aspect FROM citations WHERE "sourceId" = $1 ORDER BY id`, [seeded.source]);
    expect(stored).toEqual([
      { entityId: seeded.showId, aspect: "SHOW_PLACE" },
      { entityId: seeded.showId, aspect: "SHOW_SETLIST" },
      { entityId: seeded.showId, aspect: "SHOW_BILLING" },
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

    const mark = (what: string) => markOf(page, what);

    // Each bill row cites itself; "The bill" heading and "Billed as" cite the show (HSA-350).
    await expect(mark("the billing of the show (the bill)")).toHaveCount(1);
    await expect(mark("the billing of the show (billed as)")).toHaveCount(1);
    // The stored citation of the show's guest shows on the guest's own mark.
    await expect(mark(`the lineup of Ann ${tag} at the show`)).toHaveText("Cited 1");

    await citeFromMark(page, seeded.title, `the billing of Opener ${tag} on the bill`);
    await page.getByText("Someone for this whole set").click();
    await expect(mark("the lineup of set 1")).toHaveText("Cite");
    await citeFromMark(page, seeded.title, `the lineup of Ben ${tag} at set 1`);
    await expectCleanPage(page);

    await saveCitations(page, 2, seeded.source, 4);
    const stored = await query<{ entityId: number; aspect: string }>(`SELECT "entityId", aspect::text AS aspect FROM citations WHERE "sourceId" = $1 AND "entityId" <> $2 ORDER BY id`, [seeded.source, seeded.showId]);
    expect(stored).toEqual([
      { entityId: showEntry, aspect: "SHOW_LINEUP" },
      { entityId: billId, aspect: "SHOW_BILLING" },
      { entityId: setEntry, aspect: "SHOW_LINEUP" },
    ]);
  });
});
