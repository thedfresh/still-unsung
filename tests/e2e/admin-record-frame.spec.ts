import { randomBytes } from "node:crypto";
import { ADMIN_SIZES, signInAdminAtSize } from "../support/admin-sizes";
import { expectCleanPage } from "../support/clean-page";
import { expect, test } from "../support/e2e";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-437: the record frame of a work and a person: a header (kind, name, pills, previous and next,
// History, the ⋯ menu), a jump bar, the sections as cards, and the shared save bar. The three
// sizes are the iPad landscape, a desktop and a large desktop. Invented data only.

/** A song played at one show, between two songs of its own list, so both neighbours exist. */
async function seedSong() {
  const tag = randomBytes(4).toString("hex");
  const kind = await songWorkKind();
  const make = async (title: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, title, kind]);
    return id;
  };
  await make(`Frame Song ${tag} A`);
  const id = await make(`Frame Song ${tag} B`);
  await make(`Frame Song ${tag} C`);
  const showId = await addShow({ slug: `record-frame-${tag}`, ...(await freeDate()) });
  await addSegment(await addSet(showId, await testSetType(tag)), "a", { workId: id });
  return { id, tag, title: `Frame Song ${tag} B` };
}

async function seedPerson() {
  const tag = randomBytes(4).toString("hex");
  const id = await entity("PERSON");
  await row("people", ["id", "name", "key"], [id, `Frame Person ${tag}`, `frame-person-${tag}`]);
  return { id, name: `Frame Person ${tag}` };
}

for (const size of ADMIN_SIZES) {
  test.describe(`the record frame at ${size.name} (${size.width}×${size.height})`, () => {
    signInAdminAtSize(size);

    test("a work shows its header, a jump bar to every card, and cards in one or two columns", async ({ page }) => {
      const song = await seedSong();
      await page.goto(`/admin/works/${song.id}`);
      const record = page.getByRole("main");
      await expect(record.getByRole("heading", { level: 1 })).toContainText(song.title);
      // The pills come from the counting and wording modules.
      const pills = record.getByRole("list", { name: "Facts" });
      await expect(pills.getByRole("listitem").filter({ hasText: /^(Public|Not public)$/ })).toHaveCount(1);
      await expect(pills).toContainText("Played at 1 show");
      await expect(record.getByRole("navigation", { name: "Songs in the works list's order" })).toBeVisible();
      await expect(record.getByRole("button", { name: "History" })).toBeVisible();
      // The Work / Lyrics switch: Lyrics is a link to the lyric page.
      const switcher = record.getByRole("navigation", { name: "Work or lyrics" });
      await expect(switcher.getByRole("link", { name: "Lyrics" })).toHaveAttribute("href", `/admin/works/${song.id}/lyrics`);

      // Every link of the jump bar names a card that exists, and a click brings the card into view.
      const jump = record.getByRole("navigation", { name: "Sections of this record" });
      const links = await jump.getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href") ?? ""));
      expect(links.length).toBeGreaterThanOrEqual(10);
      for (const href of links) await expect(page.locator(href), href).toHaveCount(1);
      await jump.getByRole("link", { name: "Credits" }).click();
      await expect(page.getByRole("heading", { name: "Credits" })).toBeInViewport();
      await jump.getByRole("link", { name: "Facts kept elsewhere" }).click();
      await expect(page.getByRole("heading", { name: "Facts kept elsewhere" })).toBeInViewport();

      // One column on an iPad, two from 1400 px.
      const first = (await page.locator("section[data-section=fields]").boundingBox())!;
      const second = (await page.locator("section[data-section=written-for]").boundingBox())!;
      if (size.width >= 1400) expect(second.x).toBeGreaterThan(first.x + first.width - 1);
      else expect(Math.round(second.x)).toBe(Math.round(first.x));

      // The page does not scroll as a whole; the record pane does.
      const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, view: window.innerHeight }));
      expect(overflow.scroll).toBeLessThanOrEqual(overflow.view);
      await expectCleanPage(page);
    });

    test("the save bar stays in view while the cards scroll; one edit saves at once, two open the review", async ({ page }) => {
      const song = await seedSong();
      await page.goto(`/admin/works/${song.id}`);
      const bar = page.getByRole("region", { name: "Unsaved changes" });
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
      await expect(bar.getByRole("button", { name: "Review and save" })).toBeDisabled();

      await page.getByRole("navigation", { name: "Sections of this record" }).getByRole("link", { name: "Facts kept elsewhere" }).click();
      await expect(bar).toBeInViewport();
      await expect(bar.getByRole("button", { name: "Discard" })).toBeInViewport();

      await page.getByRole("textbox", { name: /^Page text/ }).fill("A frame note for readers.");
      await expect(bar.getByText("1 unsaved change")).toBeVisible();
      await expect(bar).toBeInViewport();
      // While the draft has unsaved changes, the previous and next links wait.
      await expect(page.getByRole("link", { name: /^Next → song:/ })).toHaveAttribute("aria-disabled", "true");

      const review = page.getByRole("dialog", { name: "Review the changes" });

      // Discard asks first, then drops the draft.
      await bar.getByRole("button", { name: "Discard" }).click();
      await bar.getByRole("button", { name: "Keep the draft" }).click();
      await expect(bar.getByText("1 unsaved change")).toBeVisible();
      await bar.getByRole("button", { name: "Discard" }).click();
      await bar.getByRole("button", { name: /^Yes, discard 1 change$/ }).click();
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
      await expect(page.getByRole("textbox", { name: /^Page text/ })).toHaveValue("");

      // One edit saves at once, with no review.
      await page.getByRole("textbox", { name: /^Page text/ }).fill("One edit, saved at once.");
      await bar.getByRole("button", { name: "Save 1 change" }).click();
      await expect(review).toBeHidden();
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
      await expect(page.getByRole("textbox", { name: /^Page text/ })).toHaveValue("One edit, saved at once.");
      await expectCleanPage(page);
    });

    test("the ⋯ menu holds Copy reference, Public page, Changes, Merge and Delete, which open as before", async ({ page }) => {
      const song = await seedSong();
      await page.goto(`/admin/works/${song.id}`);
      await page.getByRole("button", { name: "More for this work" }).click();
      const menu = page.getByRole("menu", { name: "More for this work" });
      const items = (await menu.getByRole("menuitem").allTextContents()).map((text) => text.trim());
      expect(items.filter((text) => text !== "Public page")).toEqual(["Copy reference", "Changes to this record", "Merge into another work…", "Delete this work…"]);

      await menu.getByRole("menuitem", { name: "Merge into another work…" }).click();
      const merge = page.getByRole("dialog", { name: "Merge this work into another" });
      await expect(merge).toBeVisible();
      await merge.getByRole("button", { name: "Keep both" }).click();
      await expect(merge).toBeHidden();

      await page.getByRole("button", { name: "More for this work" }).click();
      await page.getByRole("menuitem", { name: "Delete this work…" }).click();
      const remove = page.getByRole("dialog", { name: "Delete this work" });
      await expect(remove).toBeVisible();
      await remove.getByRole("button", { name: "Keep the work" }).click();
      await expect(remove).toBeHidden();

      // Changes to this record goes to the record's own list of changes.
      await page.getByRole("button", { name: "More for this work" }).click();
      await page.getByRole("menuitem", { name: "Changes to this record" }).click();
      await expect(page.getByRole("heading", { name: "Changes", exact: true })).toBeInViewport();
    });

    test("a person shows the same frame, with its own pills and cards", async ({ page }) => {
      const person = await seedPerson();
      await page.goto(`/admin/people/${person.id}`);
      const record = page.getByRole("main");
      await expect(record.getByRole("heading", { level: 1 })).toContainText(person.name);
      await expect(record.getByRole("list", { name: "Facts" })).toContainText("On stage at 0 shows");
      await expect(record.getByRole("navigation", { name: "People in the people list's order" })).toBeVisible();
      const jump = record.getByRole("navigation", { name: "Sections of this record" });
      const links = await jump.getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href") ?? ""));
      expect(links).toEqual(["#fields", "#names", "#instruments", "#page-text", "#notes", "#citations", "#links", "#read-only"]);
      for (const href of links) await expect(page.locator(href), href).toHaveCount(1);
      // One edit saves at once.
      const bar = page.getByRole("region", { name: "Unsaved changes" });
      await page.getByRole("textbox", { name: "Last name" }).fill("Framer");
      await bar.getByRole("button", { name: "Save 1 change" }).click();
      await expect(bar.getByText("No unsaved changes")).toBeVisible();
      // A new name changes the address, so the server asks for the review: the modal opens, and Back to editing closes it.
      await page.getByRole("textbox", { name: "Name", exact: true }).fill(`${person.name} Renamed`);
      await bar.getByRole("button", { name: "Save 1 change" }).click();
      const review = page.getByRole("dialog", { name: "Review the changes" });
      await expect(review).toBeVisible();
      await review.getByRole("button", { name: "Back to editing" }).click();
      await expect(review).toBeHidden();
      await expectCleanPage(page);
    });
  });
}
