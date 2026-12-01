import AxeBuilder from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function entity(kind: string): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]))[0].id;
}

/** An invented show: set 1 has three rows (Alpha, Bravo, Charlie), set 2 has one (Delta). */
async function seedShow(tag: string) {
  const showId = await entity("SHOW");
  await query(`INSERT INTO shows (id, "dateYear", "dateMonth", "dateDay", "updatedAt") VALUES ($1, 1980, 2, 4, now())`, [showId]);
  const types = [];
  for (const label of ["First set", "Second set"]) {
    types.push((await query<{ id: number }>(`INSERT INTO set_types (name, "displayName") VALUES ($1, $2) RETURNING id`, [`${label} ${tag}`, label]))[0].id);
  }
  const kindId = (await query<{ id: number }>(`INSERT INTO work_kinds (name) VALUES ($1) RETURNING id`, [`Song ${tag}`]))[0].id;
  const sets: number[] = [];
  for (const [i, typeId] of types.entries()) {
    const id = await entity("SET");
    await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, showId, i + 1, typeId]);
    sets.push(id);
  }
  const rows: Record<string, number> = {};
  for (const [name, setIndex, sortKey] of [["Alpha", 0, "a"], ["Bravo", 0, "b"], ["Charlie", 0, "c"], ["Delta", 1, "a"]] as const) {
    const workId = await entity("WORK");
    await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, $2, $3, now())`, [workId, `${name} ${tag}`, kindId]);
    const id = await entity("SEGMENT");
    await query(`INSERT INTO segments (id, "setId", "sortKey", "workId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, sets[setIndex], sortKey, workId]);
    rows[name] = id;
  }
  return { showId, sets, rows };
}

/** The changesets that wrote these records. Other tests save changesets at the same time, so count only ours. */
async function changesetsOf(table: string, ids: number[]): Promise<number[]> {
  const found = await query<{ id: number }>(`SELECT DISTINCT "changesetId" AS id FROM changeset_items WHERE "tableName" = $1 AND "recordId" = ANY($2)`, [table, ids]);
  return found.map((r) => r.id);
}

/** The work names of the rows of each set, in order. */
async function layout(page: Page, tag: string): Promise<string[][]> {
  const sets = page.locator("section[aria-labelledby^='set-']");
  const out: string[][] = [];
  for (let i = 0; i < (await sets.count()); i += 1) {
    const labels = await sets.nth(i).locator("article").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""));
    out.push(labels.map((l) => l.replace(/^segment [\d.]+ ?/, "").replace(` ${tag}`, "")));
  }
  return out;
}

test.describe("setlist row actions", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  const row = (page: Page, tag: string, name: string) => page.getByRole("article", { name: new RegExp(`^segment [\\d.]+ ${name} ${tag}$`) });
  const tick = (page: Page, tag: string, name: string) => page.getByRole("checkbox", { name: new RegExp(`^Tick segment [\\d.]+ ${name} ${tag}$`) });
  const noSideways = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  test("the menu and the insert plus work from the keyboard, and Alt+arrow moves a row across a setbreak", async ({ page }) => {
    const tag = randomBytes(3).toString("hex");
    const { showId } = await seedShow(tag);
    await page.goto(`/admin/shows/${showId}/edit`);
    await expect(row(page, tag, "Alpha")).toBeVisible();

    // The menu is a real menu button. Enter opens it on the first action, the arrow keys move, Escape returns.
    const more = (name: string) => page.getByRole("button", { name: new RegExp(`^More for segment [\\d.]+ ${name} ${tag}$`) });
    await more("Alpha").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Details" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Move to set 2: Second set" })).toBeFocused();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(more("Alpha")).toBeFocused();
    // No setbreak before the first row; one before the second.
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Setbreak before this row" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await more("Bravo").click();
    await expect(page.getByRole("menuitem", { name: "Setbreak before this row" })).toBeVisible();
    await page.keyboard.press("Escape");

    // The plus between two rows puts a blank row exactly there, and the new row takes the focus.
    await page.getByRole("button", { name: new RegExp(`^Insert a row before segment 2 Bravo ${tag}$`) }).click();
    await expect(page.getByRole("combobox", { name: /^Title of segment 2$/ })).toBeFocused();
    expect((await layout(page, tag))[0]).toEqual(["Alpha", "", "Bravo", "Charlie"]);
    await page.keyboard.press("Backspace");
    await expect.poll(async () => (await layout(page, tag))[0]).toEqual(["Alpha", "Bravo", "Charlie"]);
    // The plus after the last row of a set, and "Insert a row below" in the menu.
    await page.getByRole("button", { name: "Insert a row at the end of the set" }).first().click();
    await expect.poll(async () => (await layout(page, tag))[0]).toEqual(["Alpha", "Bravo", "Charlie", ""]);
    await page.keyboard.press("Backspace");
    await more("Alpha").click();
    await page.getByRole("menuitem", { name: "Insert a row below" }).click();
    await expect(page.getByRole("combobox", { name: /^Title of segment 2$/ })).toBeFocused();
    await page.keyboard.press("Backspace");

    // Alt+ArrowDown in the title field of the last row of set 1 moves it into set 2. The field keeps the focus.
    const charlie = page.getByRole("combobox", { name: new RegExp(`^Title of segment 3 Charlie ${tag}$`) });
    await charlie.focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha", "Bravo"], ["Charlie", "Delta"]]);
    await expect(page.getByRole("combobox", { name: new RegExp(`^Title of segment 1 Charlie ${tag}$`) })).toBeFocused();
    await page.keyboard.press("Alt+ArrowUp");
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha", "Bravo", "Charlie"], ["Delta"]]);
    await noSideways(page);
  });

  test("ticks rows, moves and deletes them together, undoes a delete, drags a row, and saves one changeset", async ({ page }) => {
    const tag = randomBytes(3).toString("hex");
    const { showId, sets, rows } = await seedShow(tag);
    await page.goto(`/admin/shows/${showId}/edit`);
    await expect(row(page, tag, "Alpha")).toBeVisible();

    // Tick one row, then Shift-click a later one: the range is ticked and a bar appears.
    await tick(page, tag, "Alpha").click();
    await tick(page, tag, "Charlie").click({ modifiers: ["Shift"] });
    const bar = page.getByRole("region", { name: "Ticked rows" });
    await expect(bar).toContainText("3 rows ticked");
    await expect(tick(page, tag, "Bravo")).toBeChecked();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    // Down moves each ticked row one place: all three cross into set 2 in order. Move to a new set.
    await bar.getByRole("button", { name: "Down", exact: true }).click();
    await expect.poll(() => layout(page, tag)).toEqual([[], ["Alpha", "Bravo", "Charlie", "Delta"]]);
    await bar.getByRole("button", { name: /^Move to… the ticked rows$/ }).click();
    await page.getByRole("menuitem", { name: "A new set" }).click();
    await expect.poll(() => layout(page, tag)).toEqual([[], ["Delta"], ["Alpha", "Bravo", "Charlie"]]);

    // Delete the ticked rows: nothing hangs from them, so they go at once, with an Undo line.
    await bar.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Deleted 3 rows." })).toBeVisible();
    await expect.poll(() => layout(page, tag)).toEqual([[], ["Delta"], []]);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect.poll(() => layout(page, tag)).toEqual([[], ["Delta"], ["Alpha", "Bravo", "Charlie"]]);

    // Ticked rows are cleared by the delete. Drag Charlie by its handle onto the top half of Alpha.
    await expect(bar).toHaveCount(0);
    const drag = async (from: string, to: string, middle: string) => {
      // The row between the two goes to the middle of the screen, so neither is under a sticky bar.
      await row(page, tag, middle).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await row(page, tag, from).getByTestId("drag-handle").dragTo(row(page, tag, to), { targetPosition: { x: 60, y: 4 } });
    };
    await drag("Charlie", "Alpha", "Bravo");
    await expect.poll(() => layout(page, tag)).toEqual([[], ["Delta"], ["Charlie", "Alpha", "Bravo"]]);
    // A ticked row drags with every ticked row, in their order.
    await tick(page, tag, "Alpha").click();
    await tick(page, tag, "Bravo").click();
    await drag("Alpha", "Charlie", "Charlie");
    await expect.poll(() => layout(page, tag)).toEqual([[], ["Delta"], ["Alpha", "Bravo", "Charlie"]]);
    await page.getByRole("button", { name: "Clear", exact: true }).click();
    await noSideways(page);

    // One review, one save: the rows now sit in the new set, in this order.
    const draft = page.getByRole("region", { name: "Unsaved changes" });
    await draft.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("region", { name: "Review the changes" }).getByRole("button", { name: /^Save \d+ changes$/ }).click();
    await expect(draft).toContainText("No unsaved changes");
    expect(await changesetsOf("segments", [rows.Alpha, rows.Bravo, rows.Charlie])).toHaveLength(1);
    const stored = await query<{ id: number; setId: number }>(`SELECT s.id, s."setId" FROM segments s WHERE s."setId" IN (SELECT id FROM sets WHERE "showId" = $1) ORDER BY s."setId", s."sortKey"`, [showId]);
    const third = stored.filter((s) => s.setId !== sets[0] && s.setId !== sets[1]);
    expect(third.map((s) => s.id)).toEqual([rows.Alpha, rows.Bravo, rows.Charlie]);
    expect(stored.filter((s) => s.setId === sets[1]).map((s) => s.id)).toEqual([rows.Delta]);
  });

  test("sets: a setbreak, a drop onto an empty set, join, the set header, and a set delete saved in one changeset", async ({ page }) => {
    const tag = randomBytes(3).toString("hex");
    const { showId, sets, rows } = await seedShow(tag);
    const reasonId = (await query<{ id: number }>(`INSERT INTO incomplete_reasons (name) VALUES ($1) RETURNING id`, [`assumed ${tag}`]))[0].id;
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/admin/shows/${showId}/edit`);
    await expect(row(page, tag, "Alpha")).toBeVisible();
    const more = (name: string) => page.getByRole("button", { name: new RegExp(`^More for segment [\\d.]+ ${name} ${tag}$`) });
    const sections = page.locator("section[aria-labelledby^='set-']");

    // A setbreak before Bravo: the new set follows set 1, takes Bravo and Charlie, and has the next set type.
    await more("Bravo").click();
    await page.getByRole("menuitem", { name: "Setbreak before this row" }).click();
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha"], ["Bravo", "Charlie"], ["Delta"]]);
    await expect(page.getByRole("heading", { name: "Set 2: Second set" })).toBeVisible();
    await expect(sections.nth(1)).toContainText("2 rows");

    // Add a set at the end, then drop Delta onto it while it is empty.
    await page.getByRole("button", { name: "Add the set" }).click();
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha"], ["Bravo", "Charlie"], ["Delta"], []]);
    // The two sets are taller than the screen, so the drag is sent as events instead of mouse moves.
    const transfer = await page.evaluateHandle(() => new DataTransfer());
    await row(page, tag, "Delta").getByTestId("drag-handle").dispatchEvent("dragstart", { dataTransfer: transfer });
    await sections.nth(3).dispatchEvent("dragover", { dataTransfer: transfer });
    await sections.nth(3).dispatchEvent("drop", { dataTransfer: transfer });
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha"], ["Bravo", "Charlie"], [], ["Delta"]]);

    // An empty set goes at once. Set 3 is empty now.
    await page.getByRole("button", { name: "Delete set 3", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Deleted set 3." })).toBeVisible();
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha"], ["Bravo", "Charlie"], ["Delta"]]);

    // Join set 3 with the set above: the setbreak goes. The first set has no join button.
    await expect(page.getByRole("button", { name: "Join set 1 with the set above" })).toBeDisabled();
    await page.getByRole("button", { name: "Join set 3 with the set above" }).click();
    await expect.poll(() => layout(page, tag)).toEqual([["Alpha"], ["Bravo", "Charlie", "Delta"]]);

    // The header: the set band and why the set is incomplete are one step away.
    await page.getByText("Band and why incomplete (set 1)").click();
    await page.getByLabel("Why set 1 is incomplete").selectOption({ label: `assumed ${tag}` });
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await noSideways(page);

    // A set with rows asks first, lists what goes, and the delete can be undone.
    await page.getByRole("button", { name: "Delete set 2", exact: true }).click();
    const ask = page.getByRole("alertdialog", { name: "Confirm the delete" });
    await expect(ask).toContainText("Delete this set with its 3 rows?");
    await ask.getByRole("button", { name: "Keep" }).click();
    await expect(sections).toHaveCount(2);
    await page.getByRole("button", { name: "Delete set 2", exact: true }).click();
    await page.getByRole("button", { name: "Delete the set" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Deleted set 2 with 3 rows." })).toBeVisible();
    await expect(sections).toHaveCount(1);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(sections).toHaveCount(2);
    await page.getByRole("button", { name: "Delete set 2", exact: true }).click();
    await page.getByRole("button", { name: "Delete the set" }).click();
    await expect(sections).toHaveCount(1);

    // One changeset saves the reason, the moves and the deletes.
    const draft = page.getByRole("region", { name: "Unsaved changes" });
    await draft.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("region", { name: "Review the changes" }).getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect(draft).toContainText("No unsaved changes");
    expect((await query<{ id: number; incompleteReasonId: number | null }>(`SELECT id, "incompleteReasonId" FROM sets WHERE "showId" = $1`, [showId]))).toEqual([{ id: sets[0], incompleteReasonId: reasonId }]);
    expect((await query<{ id: number }>(`SELECT id FROM segments WHERE "setId" = $1`, [sets[0]])).map((r) => r.id)).toEqual([rows.Alpha]);
    expect(await query(`SELECT 1 FROM segments WHERE id = ANY($1)`, [[rows.Bravo, rows.Charlie, rows.Delta]])).toHaveLength(0);
    expect(await changesetsOf("segments", [rows.Bravo, rows.Charlie, rows.Delta])).toHaveLength(1);
    expect(await changesetsOf("sets", [sets[1]])).toEqual(await changesetsOf("segments", [rows.Bravo]));
  });

  test("a delete that takes records with it asks first, lists them, and saves them in one changeset", async ({ page }) => {
    const tag = randomBytes(3).toString("hex");
    const { showId, rows } = await seedShow(tag);
    const noteId = (await query<{ id: number }>(`INSERT INTO notes (body, "updatedAt") VALUES ($1, now()) RETURNING id`, [`A remark ${tag}`]))[0].id;
    await query(`INSERT INTO note_attachments ("noteId", "entityId") VALUES ($1, $2)`, [noteId, rows.Bravo]);
    // An invented guest with two instruments: the instruments hang from the lineup entry.
    const personId = await entity("PERSON");
    await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [personId, `Guest ${tag}`, `guest-${tag}`]);
    const lineupId = await entity("LINEUP_ENTRY");
    await query(`INSERT INTO lineup_entries (id, "segmentId", "personId", "updatedAt") VALUES ($1, $2, $3, now())`, [lineupId, rows.Bravo, personId]);
    for (const name of ["Fiddle", "Banjo"]) {
      const id = (await query<{ id: number }>(`INSERT INTO instruments (name, "displayName") VALUES ($1, $2) RETURNING id`, [`${name} ${tag}`, name]))[0].id;
      await query(`INSERT INTO lineup_instruments ("lineupEntryId", "instrumentId") VALUES ($1, $2)`, [lineupId, id]);
    }
    await page.goto(`/admin/shows/${showId}/edit`);

    await page.getByRole("button", { name: new RegExp(`^Delete segment 2 Bravo ${tag}$`) }).click();
    const ask = page.getByRole("alertdialog", { name: "Confirm the delete" });
    await expect(ask).toContainText("1 lineup entry with 2 instruments");
    await expect(ask).toContainText("1 note");
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
    await ask.getByRole("button", { name: "Keep" }).click();
    await expect(row(page, tag, "Bravo")).toBeVisible();
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("No unsaved changes");

    await page.getByRole("button", { name: new RegExp(`^Delete segment 2 Bravo ${tag}$`) }).click();
    await page.getByRole("alertdialog", { name: "Confirm the delete" }).getByRole("button", { name: /^Delete with them$/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Deleted 1 row and 1 lineup entry with 2 instruments, 1 note." })).toBeVisible();
    await expect(row(page, tag, "Bravo")).toHaveCount(0);
    // Undo brings the row back. Delete it again, then restore it from its own line.
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(row(page, tag, "Bravo")).toBeVisible();
    await expect(page.getByRole("region", { name: "Unsaved changes" })).toContainText("No unsaved changes");
    await page.getByRole("button", { name: new RegExp(`^Delete segment 2 Bravo ${tag}$`) }).click();
    await page.getByRole("button", { name: /^Delete with them$/ }).click();
    await expect(page.getByRole("button", { name: `Restore Bravo ${tag}` })).toBeVisible();

    const draft = page.getByRole("region", { name: "Unsaved changes" });
    await draft.getByRole("button", { name: /^Save 1 change$/ }).click();
    await expect(draft).toContainText("No unsaved changes");
    // The row, its note attachment and the note itself went in one changeset.
    const changeset = await changesetsOf("segments", [rows.Bravo]);
    expect(changeset).toHaveLength(1);
    expect(await changesetsOf("notes", [noteId])).toEqual(changeset);
    expect(await query(`SELECT 1 FROM segments WHERE id = $1`, [rows.Bravo])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM notes WHERE id = $1`, [noteId])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM lineup_entries WHERE id = $1`, [lineupId])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM lineup_instruments WHERE "lineupEntryId" = $1`, [lineupId])).toHaveLength(0);
    expect(await changesetsOf("lineup_entries", [lineupId])).toEqual(changeset);
    await noSideways(page);
  });
});
