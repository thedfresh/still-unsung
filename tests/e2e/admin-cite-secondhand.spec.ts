import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { expectCleanPage } from "../support/clean-page";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { addShow } from "../support/show-builder";

// HSA-407: the citation form in the show editor. It opens in a modal with room to read, and it
// holds the secondhand path (item 132): a source, the person who relayed it, and a note, with a new
// source and a new person made from the form. Invented data only.

async function seedShow() {
  const tag = randomBytes(4).toString("hex");
  const slug = `second-${tag}`;
  const showId = await addShow({ slug, year: 1984, month: 3, day: 9 });
  return { tag, slug, showId };
}

test.describe("the citation form in the show editor (HSA-407)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "The show editor is for desktop and tablet widths.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("opens as a modal with fields at their normal size, at desktop and tablet widths", async ({ page }) => {
    const { showId } = await seedShow();
    await page.goto(`/admin/shows/${showId}`);
    await page.getByRole("button", { name: "Cite the date of the show" }).click();
    const modal = page.getByRole("dialog", { name: "Cite the date of the show" });
    await expect(modal).toBeVisible();
    const view = page.viewportSize()!;
    const frame = (await modal.boundingBox())!;
    expect(frame.width).toBeGreaterThan(Math.min(view.width * 0.8, 600));
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.width).toBeLessThanOrEqual(view.width);
    // Every field is wide enough to type in, and the add button is whole inside the frame.
    for (const field of [modal.getByRole("textbox", { name: "Where in it: page, track or time (optional)" }), modal.getByLabel("Cited on (optional)"), modal.getByRole("textbox", { name: "How strong is it? A note (optional)" })]) {
      expect((await field.boundingBox())!.width).toBeGreaterThan(200);
    }
    const add = (await modal.getByRole("button", { name: "Add the citation of the date of the show" }).boundingBox())!;
    expect(add.x).toBeGreaterThanOrEqual(frame.x);
    expect(add.x + add.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(add.width).toBeGreaterThan(100);
    // The "Relayed by" field sits beside the picked source, not lower down. With a recording, it reads "Listened by".
    await expect(modal.getByText("Relayed by (optional):")).toBeVisible();
    await modal.getByRole("radio", { name: "Recording" }).check();
    await expect(modal.getByText("Listened by (optional):")).toBeVisible();
    await expect(modal.getByText("Relayed by (optional):")).toBeHidden();
    await expectCleanPage(page);
  });

  test("Escape closes the open list of a picker first, and the modal on the next press", async ({ page }) => {
    const { showId } = await seedShow();
    await page.goto(`/admin/shows/${showId}`);
    await page.getByRole("button", { name: "Cite the date of the show" }).click();
    const modal = page.getByRole("dialog", { name: "Cite the date of the show" });
    await modal.getByRole("button", { name: "Find source" }).click();
    const box = modal.getByRole("combobox", { name: "Search source by name" });
    await box.fill("Hotline");
    const list = modal.getByRole("listbox", { name: "Matching source" });
    await expect(list).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(modal).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(page.getByRole("button", { name: "Cite the date of the show" })).toBeFocused();
  });

  test("Escape keeps the entries of a partly filled add form, and only Cancel discards them", async ({ page }) => {
    const { showId } = await seedShow();
    await page.goto(`/admin/shows/${showId}`);
    const open = () => page.getByRole("button", { name: "Cite the date of the show" }).click();
    await open();
    const modal = page.getByRole("dialog", { name: "Cite the date of the show" });
    const note = modal.getByRole("textbox", { name: "How strong is it? A note (optional)" });
    await modal.getByRole("button", { name: "Find source" }).click();
    await modal.getByRole("combobox", { name: "Search source by name" }).fill("Kept Flyer");
    await modal.getByRole("option", { name: "+ new source: Kept Flyer" }).click();
    await note.fill("a partly filled note");
    // The first Escape closes the modal, and the fields are not reset.
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await open();
    await expect(modal.getByText("Kept Flyer (new source)")).toBeVisible();
    await expect(note).toHaveValue("a partly filled note");
    // Escape with a picker list open closes only the list, and the note stays.
    await modal.getByRole("button", { name: "Find person who relayed it" }).click();
    await modal.getByRole("combobox", { name: "Search person who relayed it by name" }).fill("Kept");
    const list = modal.getByRole("listbox", { name: "Matching person who relayed it" });
    await expect(list).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(modal).toBeVisible();
    await expect(note).toHaveValue("a partly filled note");
    // Only Cancel discards.
    await modal.getByRole("button", { name: "Cancel the new citation of the date of the show" }).click();
    await expect(note).toHaveValue("");
    await expect(modal.getByText("Kept Flyer (new source)")).toBeHidden();
    await page.keyboard.press("Escape");
    await open();
    await expect(note).toHaveValue("");
  });

  test("cites a date from a new source relayed by a new person, and shows both once saved", async ({ page }) => {
    const { tag, slug, showId } = await seedShow();
    const hotline = `Hotline ${tag}`;
    const person = `Relay Person ${tag}`;
    const note = `Relayed by ${person}; not seen by the curator`;
    await page.goto(`/admin/shows/${showId}`);
    await page.getByRole("button", { name: "Cite the date of the show" }).click();
    const modal = page.getByRole("dialog", { name: "Cite the date of the show" });

    await modal.getByRole("button", { name: "Find source" }).click();
    await modal.getByRole("combobox", { name: "Search source by name" }).fill(hotline);
    await modal.getByRole("option", { name: `+ new source: ${hotline}` }).click();
    await expect(modal.getByText(`${hotline} (new source)`)).toBeVisible();

    await modal.getByRole("button", { name: "Find person who relayed it" }).click();
    await modal.getByRole("combobox", { name: "Search person who relayed it by name" }).fill(person);
    await modal.getByRole("option", { name: `+ new person: ${person}` }).click();
    await expect(modal.getByText(`${person} (new person)`)).toBeVisible();

    await modal.getByRole("textbox", { name: "How strong is it? A note (optional)" }).fill(note);
    await modal.getByRole("button", { name: "Add the citation of the date of the show" }).click();
    await expect(modal.getByRole("list", { name: "Citations of the date of the show" })).toContainText(`source "${hotline}", contributor ${person}`);
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();

    const bar = page.getByRole("region", { name: "Unsaved changes" });
    await bar.getByRole("button", { name: "Review and save" }).click();
    for (const title of [`New source: ${hotline}`, `New person: ${person}`, "Citation of the date of the show New"]) {
      await expect(page.getByRole("checkbox", { name: title })).toBeChecked();
    }
    await page.getByRole("button", { name: "Save 3 changes" }).click();

    type Stored = { source: string; contributor: string; note: string; place: string | null };
    const read = () =>
      query<Stored>(
        `SELECT s.title AS source, p.name AS contributor, c.note, c.place FROM citations c JOIN sources s ON s.id = c."sourceId" JOIN people p ON p.id = c."contributorId" WHERE c."entityId" = $1 AND c.aspect = 'SHOW_DATE'`,
        [showId],
      );
    await expect.poll(async () => (await read()).length).toBe(1);
    expect(await read()).toEqual([{ source: hotline, contributor: person, note, place: null }]);

    // The Changes page lists the citation with its source and the person who relayed it.
    await page.goto("/admin/changes");
    await page.getByRole("complementary", { name: "List" }).locator("li a").first().click();
    const line = page.getByRole("main");
    await expect(line).toContainText(`New source: ${hotline}`);
    await expect(line).toContainText(`New person: ${person}`);
    await expect(line).toContainText(`source: (new) Source "${hotline}"`);
    await expect(line).toContainText(`contributor: (new) Person "${person}"`);

    // The public cite block names the source and who reported it.
    await page.goto(`/shows/${slug}?view=sources`);
    await expect(page.getByText(`${hotline}; reported by ${person}`).first()).toBeVisible();
  });
});
