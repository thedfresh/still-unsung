import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-353: "Sung by" in the opened row, a table with one line per singer: the person or a singer
// who is not known, the role, the scope (whole row, a passage of the work, or a description) and
// the singer's own delivery. Invented data only. The editor is for desktop and tablet landscape;
// these tests run at desktop width.

async function seedSong() {
  const tag = randomBytes(4).toString("hex");
  const work = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [work, `Lantern ${tag}`, await songWorkKind()]);
  const chorus = await entity("PASSAGE");
  await row("passages", ["id", "workId", "label"], [chorus, work, `chorus ${tag}`]);
  const singer = await entity("PERSON");
  await row("people", ["id", "name", "key"], [singer, `Wren ${tag}`, `singer-wren-${tag}`]);
  const showId = await addShow({ slug: `singers-${tag}`, year: 1984, month: 8, day: 4 });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { segmentIds } = await addSetlist(showId, setType, [{ workId: work }]);
  return { tag, showId, segmentId: segmentIds[0], chorus, singer, singerName: `Wren ${tag}`, row: `segment 1 Lantern ${tag}` };
}

type Stored = { personId: number | null; role: string; delivery: string | null; passageId: number | null; scopeNote: string | null };
const storedOf = (segmentId: number) =>
  query<Stored>(`SELECT "personId", role::text AS role, delivery::text AS delivery, "passageId", "scopeNote" FROM vocal_entries WHERE "segmentId" = $1 ORDER BY id`, [segmentId]);

test.describe("the singers of a song in the show editor (HSA-353)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("adds an unknown singer and a person with a passage, a description and a delivery; saves, reloads, changes and removes them", async ({ page }) => {
    const seeded = await seedSong();
    const { singerName } = seeded;
    await page.goto(`/admin/shows/${seeded.showId}`);
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    const who = page.getByRole("region", { name: `Who played and sang on ${seeded.row}` });
    await expect(who.getByText("Nobody recorded: the work's default singer sings it.")).toBeVisible();

    // An unknown singer: with no lead yet, the first singer is the lead.
    await who.getByRole("button", { name: "+ Unknown singer" }).click();
    const table = who.getByRole("table", { name: `Sung by on ${seeded.row}` });
    await expect(table.getByText("Unknown singer")).toBeVisible();
    await expect(table.getByRole("combobox", { name: `Role of Unknown singer (lead) on ${seeded.row}` })).toHaveValue("LEAD");
    // A second lead of the whole row is refused.
    await who.getByRole("combobox", { name: "Add the next singer as" }).selectOption("LEAD");
    await who.getByRole("button", { name: "+ Unknown singer" }).click();
    await expect(page.getByText("This song already has a lead singer of the whole row.").first()).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(2);

    // The unknown singer sang a described part.
    await table.getByRole("combobox", { name: `Scope of Unknown singer (lead) on ${seeded.row}` }).selectOption({ label: "A description" });
    await table.getByRole("textbox", { name: `Description of the scope of Unknown singer (lead) on ${seeded.row}` }).fill("last chorus only");

    // A person in harmony, on the work's chorus, spoken.
    await who.getByRole("combobox", { name: "Add the next singer as" }).selectOption("HARMONY");
    await who.getByRole("button", { name: "Find singer to add" }).click();
    await who.getByRole("textbox", { name: "Search singer to add by name" }).fill(singerName);
    await who.getByRole("button", { name: "Search", exact: true }).click();
    await who.getByRole("button", { name: `Use ${singerName}` }).click();
    await table.getByRole("combobox", { name: `Scope of ${singerName} (harmony) on ${seeded.row}` }).selectOption({ label: `Passage: chorus ${seeded.tag}` });
    await table.getByRole("combobox", { name: `Delivery of ${singerName} (harmony) on ${seeded.row}` }).selectOption({ label: "Spoken" });
    await expectCleanPage(page);

    // The review lists the scope and the delivery.
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByText('"last chorus only"').first()).toBeVisible();
    await expect(page.getByText(`passage: chorus ${seeded.tag}`).first()).toBeVisible();
    await page.getByRole("button", { name: "Save 2 changes" }).click();
    await expect.poll(async () => (await storedOf(seeded.segmentId)).length).toBe(2);
    expect(await storedOf(seeded.segmentId)).toEqual([
      { personId: null, role: "LEAD", delivery: null, passageId: null, scopeNote: "last chorus only" },
      { personId: seeded.singer, role: "HARMONY", delivery: "SPOKEN", passageId: seeded.chorus, scopeNote: null },
    ]);

    // On reload, the table shows what saved.
    await page.reload();
    await page.getByRole("button", { name: `Details of ${seeded.row}` }).click();
    await expect(table.getByRole("textbox", { name: `Description of the scope of Unknown singer (lead) on ${seeded.row}` })).toHaveValue("last chorus only");
    await expect(table.getByRole("combobox", { name: `Scope of ${singerName} (harmony) on ${seeded.row}` })).toHaveValue(`p-${seeded.chorus}`);
    await expect(table.getByRole("combobox", { name: `Delivery of ${singerName} (harmony) on ${seeded.row}` })).toHaveValue("SPOKEN");

    // Change the person back to the whole row and the row's delivery; remove the unknown singer.
    await table.getByRole("combobox", { name: `Scope of ${singerName} (harmony) on ${seeded.row}` }).selectOption({ label: "Whole row" });
    await table.getByRole("combobox", { name: `Delivery of ${singerName} (harmony) on ${seeded.row}` }).selectOption({ label: "As row" });
    await table.getByRole("button", { name: `Remove Unknown singer (lead) on ${seeded.row} from the vocals` }).click();
    await bar.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save 2 changes" }).click();
    await expect.poll(async () => (await storedOf(seeded.segmentId)).length).toBe(1);
    expect(await storedOf(seeded.segmentId)).toEqual([{ personId: seeded.singer, role: "HARMONY", delivery: null, passageId: null, scopeNote: null }]);
  });
});
