import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSet, addShow, entity, listValue, row, testSetType } from "../support/show-builder";

// HSA-360: the show editor's Recordings section and the outside IDs of the show and of each
// recording. Invented data only. The editor is for desktop and tablet landscape; these tests run
// at desktop width.

async function seedRecordings() {
  const tag = randomBytes(4).toString("hex");
  const showId = await addShow({ slug: `rec-${tag}`, year: 1984, month: 8, day: 9 });
  const type = `Reel ${tag}`;
  const typeId = await listValue("recording_types", "name", type);
  const system = `Archive ${tag}`;
  const systemId = await listValue("link_systems", "name", system, { purpose: "IDENTIFY" });
  const taper = await entity("PERSON");
  await row("people", ["id", "name", "key"], [taper, `Tess ${tag}`, `rec-tess-${tag}`]);
  const plain = await entity("RECORDING");
  await row("recordings", ["id", "showId", "recordingTypeId", "taperId", "lengthMinutes"], [plain, showId, typeId, taper, 60]);
  // A second recording that a citation of the set names: it cannot be deleted.
  const cited = await entity("RECORDING");
  await row("recordings", ["id", "showId", "recordingTypeId"], [cited, showId, typeId]);
  const setType = await testSetType(tag);
  const setId = await addSet(showId, setType);
  await row("citations", ["entityId", "recordingId"], [setId, cited]);
  return { tag, showId, type, system, systemId, plain, cited };
}

test.describe("the recordings of the show editor (HSA-360)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("adds a recording, edits one in place with an outside ID, edits the show's outside IDs, and deletes one that nothing names", async ({ page }) => {
    const s = await seedRecordings();
    const plain = `the ${s.type} recording #${s.plain}`;
    const cited = `the ${s.type} recording #${s.cited}`;
    await page.goto(`/admin/shows/${s.showId}`);
    const section = page.getByRole("region", { name: "Recordings" });
    await expect(section.getByRole("button", { name: `${s.type} · taper Tess ${s.tag} · 60 min · in circulation (${plain})` })).toBeVisible();

    // A recording that a citation names cannot be deleted: the editor says how many and where.
    await section.getByRole("button", { name: new RegExp(`\\(${cited}\\)$`) }).click();
    await expect(section.getByRole("button", { name: `Delete ${cited}` })).toBeDisabled();
    await expect(section.getByText("This recording cannot be deleted: 1 citation names it (set 1). Remove the citations first.")).toBeVisible();

    // Open the first recording in place: a longer length, featured, and an outside ID in its panel.
    const line = section.getByRole("button", { name: new RegExp(`\\(${plain}\\)$`) });
    await line.click();
    await expect(line).toHaveAttribute("aria-expanded", "true");
    await section.getByRole("textbox", { name: `Length of ${plain}, in minutes` }).fill("95");
    await section.getByRole("checkbox", { name: "Featured" }).check();
    await section.getByRole("textbox", { name: `Featured text of ${plain}` }).fill("The clearest tape.");
    await section.getByRole("checkbox", { name: "Recommended" }).check();
    await section.getByRole("textbox", { name: `Source of ${plain}` }).fill("Invented source text.");
    await section.getByRole("button", { name: `More for ${plain}` }).click();
    await section.getByRole("menuitem", { name: "Notes, mentions and changes" }).click();
    const recPanel = section.getByRole("region", { name: `Notes, mentions and changes of ${plain}` });
    await recPanel.getByRole("button", { name: `Add an outside ID of ${plain}` }).click();
    await recPanel.getByRole("combobox", { name: `System of outside ID 1 of ${plain}` }).selectOption({ label: s.system });
    await recPanel.getByRole("textbox", { name: `Value of outside ID 1 of ${plain}` }).fill(`tape-${s.tag}`);
    await recPanel.getByRole("button", { name: `Close the notes, mentions and changes of ${plain}` }).click();
    await expect(section.getByRole("button", { name: `More for ${plain}` })).toBeFocused();

    // A new recording: its type and length; it has no panel until it saves.
    await section.getByRole("button", { name: "+ Add a recording" }).click();
    await section.getByRole("combobox", { name: "Type", exact: true }).selectOption({ label: s.type });
    const made = `the ${s.type} recording (new)`;
    await section.getByRole("textbox", { name: `Length of ${made}, in minutes` }).fill("42");
    await expect(section.getByText("Save the recording first: its notes, mentions and outside IDs hang from a saved record.")).toBeVisible();

    // The show's own outside ID, in the show's panel.
    const showPanel = page.getByRole("region", { name: "Notes, mentions and changes of the show" });
    await showPanel.getByRole("button", { name: "Add an outside ID of the show" }).click();
    await showPanel.getByRole("combobox", { name: "System of outside ID 1 of the show" }).selectOption({ label: s.system });
    await showPanel.getByRole("textbox", { name: "Value of outside ID 1 of the show" }).fill(`show-${s.tag}`);
    await expectCleanPage(page);

    // The review lists each change, and the save writes them.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await expect(bar.getByText("4 unsaved changes")).toBeVisible();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText(`Recording: ${s.type} recording (new)`).first()).toBeVisible();
    await page.getByRole("button", { name: "Save 4 changes" }).click();
    await expect
      .poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM recordings WHERE "showId" = $1`, [s.showId]))[0].n)
      .toBe(3);
    const [stored] = await query(`SELECT "lengthMinutes", featured, "featuredText", source, recommended, "showPlayer" FROM recordings WHERE id = $1`, [s.plain]);
    expect(stored).toEqual({ lengthMinutes: 95, featured: true, featuredText: "The clearest tape.", source: "Invented source text.", recommended: true, showPlayer: false });
    const ids = await query(`SELECT "entityId", "linkSystemId", value FROM external_ids WHERE "entityId" IN ($1, $2) ORDER BY "entityId"`, [s.showId, s.plain]);
    expect(ids).toEqual([
      { entityId: s.showId, linkSystemId: s.systemId, value: `show-${s.tag}` },
      { entityId: s.plain, linkSystemId: s.systemId, value: `tape-${s.tag}` },
    ]);

    // On reload, the line shows what saved; delete the recording, which takes its outside ID.
    await page.reload();
    const saved = section.getByRole("button", { name: `${s.type} · taper Tess ${s.tag} · 95 min · in circulation · featured (${plain})` });
    await saved.click();
    await section.getByRole("button", { name: `Delete ${plain}` }).click();
    await expect(section.getByRole("button", { name: `Keep ${plain}` })).toBeVisible();
    // One change saves straight from the bar.
    await bar.getByRole("button", { name: "Save 1 change" }).click();
    await expect.poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM recordings WHERE id = $1`, [s.plain]))[0].n).toBe(0);
    expect((await query<{ n: number }>(`SELECT count(*)::int AS n FROM external_ids WHERE "entityId" = $1`, [s.plain]))[0].n).toBe(0);
  });
});
