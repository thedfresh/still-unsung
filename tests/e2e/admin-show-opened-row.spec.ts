import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// HSA-229: the opened row of a setlist in the show editor: what it is, who spoke it, how it was
// played and the words. One row is open at a time; each change goes into the draft, and the
// row's chips follow it. Invented data only. The editor is for desktop and tablet landscape;
// these tests run at desktop width.

async function seedRows() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const work = async (title: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, title, kind]);
    return id;
  };
  const [first, second, ballad] = [await work(`Riverside ${tag}`), await work(`Hilltop ${tag}`), await work(`Old Ballad ${tag}`)];
  const speaker = await entity("PERSON");
  await row("people", ["id", "name", "key"], [speaker, `Pat Speaker ${tag}`, `pat-speaker-${tag}`]);
  const showId = await addShow({ slug: `opened-row-${tag}`, year: 1981, month: 3, day: 7 });
  const setType = await listValue("set_types", "name", `Set ${tag}`, { displayName: "First set" });
  const { segmentIds } = await addSetlist(showId, setType, [{ workId: first }, { workId: second }]);
  return { showId, segmentId: segmentIds[0], ballad, speaker, first: `Riverside ${tag}`, second: `Hilltop ${tag}`, balladTitle: `Old Ballad ${tag}`, speakerName: `Pat Speaker ${tag}` };
}

test.describe("the opened row of a setlist (HSA-229)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "These tests run at desktop width; the tablet layout has its own tests.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("opens one row at a time, counts net changes, shows the chips at once, and saves every fact in one change", async ({ page }) => {
    const seeded = await seedRows();
    await page.goto(`/admin/shows/${seeded.showId}`);
    const one = `segment 1 ${seeded.first}`;
    const two = `segment 2 ${seeded.second}`;
    const bar = page.getByRole("region", { name: "Unsaved changes" });

    // Enter on the row number opens the details; opening another row closes the first.
    await page.getByRole("button", { name: `Details of ${one}` }).press("Enter");
    await expect(page.getByRole("region", { name: `Details of ${one}` })).toBeVisible();
    await page.getByRole("button", { name: `Details of ${two}` }).click();
    await expect(page.getByRole("region", { name: `Details of ${two}` })).toBeVisible();
    await expect(page.getByRole("region", { name: `Details of ${one}` })).toHaveCount(0);
    await page.getByRole("button", { name: `More for ${one}` }).click();
    await page.getByRole("menuitem", { name: "Details" }).click();
    await expect(page.getByRole("region", { name: `Details of ${two}` })).toHaveCount(0);
    const details = page.getByRole("region", { name: `Details of ${one}` });
    const chips = page.getByRole("article", { name: one }).getByRole("list", { name: `Facts of ${one}` });

    // Partial, then fragment, is one change; back to complete is none.
    const played = details.getByRole("region", { name: `How ${one} was played` });
    // Extent is a row of buttons: a radio group (HSA-361).
    const extent = played.getByRole("radiogroup", { name: "Extent" });
    await extent.getByRole("radio", { name: "Partial" }).check();
    await extent.getByRole("radio", { name: "Fragment" }).check();
    await expect(chips.getByText("fragment", { exact: true })).toBeVisible();
    await expect(bar.getByText("1 unsaved change")).toBeVisible();
    await extent.getByRole("radio", { name: "Complete" }).check();
    await expect(bar.getByText("No unsaved changes")).toBeVisible();
    await expect(chips).toHaveCount(0);

    await extent.getByRole("radio", { name: "Fragment" }).check();
    await played.getByRole("checkbox", { name: "Cut at the start" }).check();
    await played.getByRole("combobox", { name: "How sure it was played" }).selectOption("PROBABLE");

    // Words from: a catalogue picker, never free text.
    const what = details.getByRole("region", { name: `What ${one} is` });
    await what.getByRole("button", { name: "Find words from" }).click();
    await what.getByRole("textbox", { name: "Search words from by name" }).fill(seeded.balladTitle);
    await what.getByRole("button", { name: "Search", exact: true }).click();
    await what.getByRole("button", { name: `Use ${seeded.balladTitle}` }).click();
    await what.getByRole("combobox", { name: "How sure: words from" }).selectOption("POSSIBLE");

    // Spoken by: Hunter by default; someone else is named on the row.
    const spoken = details.getByRole("region", { name: `Who spoke ${one}` });
    await expect(spoken.getByText(/\(the default\)/)).toBeVisible();
    await spoken.getByRole("button", { name: "Find spoken by" }).click();
    await spoken.getByRole("textbox", { name: "Search spoken by by name" }).fill(seeded.speakerName);
    await spoken.getByRole("button", { name: "Search", exact: true }).click();
    await spoken.getByRole("button", { name: `Use ${seeded.speakerName}` }).click();

    const words = details.getByRole("region", { name: `The words of ${one}` });
    await words.getByRole("textbox", { name: "Summary (public)" }).fill("A short summary.");
    await expect(words.getByText("16 of 300 characters")).toBeVisible();
    await words.getByRole("textbox", { name: "Words as heard (private)" }).fill("the words as heard");
    await words.getByRole("checkbox", { name: "The words may be shown publicly" }).check();

    for (const chip of ["fragment", "cut at start", "played (probable)", `words from ${seeded.balladTitle} (possible)`, `by ${seeded.speakerName}`]) {
      await expect(chips.getByText(chip, { exact: true })).toBeVisible();
    }
    await expectCleanPage(page);

    await details.getByRole("button", { name: `Close the details of ${one}` }).click();
    await expect(details).toHaveCount(0);
    await expect(bar.getByText("1 unsaved change")).toBeVisible();
    await bar.getByRole("button", { name: "Save 1 change" }).click();
    await expect
      .poll(async () => (await query<{ extent: string }>(`SELECT extent::text AS extent FROM segments WHERE id = $1`, [seeded.segmentId]))[0].extent)
      .toBe("FRAGMENT");
    const [stored] = await query(
      `SELECT "cutAtStart", "playedCertainty"::text AS played, "wordsFromWorkId", "wordsFromCertainty"::text AS "wordsSure", "deliveredById", summary, "wordsAsHeard", "wordsPublic" FROM segments WHERE id = $1`,
      [seeded.segmentId],
    );
    expect(stored).toEqual({
      cutAtStart: true,
      played: "PROBABLE",
      wordsFromWorkId: seeded.ballad,
      wordsSure: "POSSIBLE",
      deliveredById: seeded.speaker,
      summary: "A short summary.",
      wordsAsHeard: "the words as heard",
      wordsPublic: true,
    });
  });

  test("a talk row has no work until it recites one, and then keeps its extent", async ({ page }) => {
    const seeded = await seedRows();
    await query(`UPDATE segments SET "workId" = NULL, delivery = 'SPOKEN' WHERE id = $1`, [seeded.segmentId]);
    await page.goto(`/admin/shows/${seeded.showId}`);
    const one = "segment 1";
    await page.getByRole("button", { name: `Details of ${one}` }).click();
    const details = page.getByRole("region", { name: `Details of ${one}` });
    await expect(details.getByRole("radiogroup", { name: "Extent" })).toHaveCount(0);
    await details.getByRole("button", { name: "It recites a work…" }).click();
    await details.getByRole("button", { name: "Find work it recites" }).click();
    await details.getByRole("textbox", { name: "Search work it recites by name" }).fill(seeded.balladTitle);
    await details.getByRole("button", { name: "Search", exact: true }).click();
    await details.getByRole("button", { name: `Use ${seeded.balladTitle}` }).click();
    // The row's name now carries the work, so the details region is found again by it.
    const reciting = page.getByRole("region", { name: `Details of ${one} ${seeded.balladTitle}` });
    await reciting.getByRole("radiogroup", { name: "Extent" }).getByRole("radio", { name: "Fragment" }).check();
    await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Save 1 change" }).click();
    await expect
      .poll(async () => (await query<{ workId: number; delivery: string; extent: string }>(`SELECT "workId", delivery::text AS delivery, extent::text AS extent FROM segments WHERE id = $1`, [seeded.segmentId]))[0])
      .toEqual({ workId: seeded.ballad, delivery: "SPOKEN", extent: "FRAGMENT" });
  });
});
