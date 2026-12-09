import AxeBuilder from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { waitForHydration } from "../support/hydrated";
import { entity, seedBookText, WCAG } from "../support/lyric-work-seed";

// HSA-408: Review and save opens in one modal frame. The page behind is dimmed and inert, Escape
// and the × close it, and focus returns to the button that opened it. Invented data only.

for (const size of [
  { name: "desktop", width: 1280, height: 800 },
  { name: "iPad", width: 1180, height: 820 },
]) {
  test(`Review and save is a modal at ${size.name} width`, async ({ page, context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
    const suffix = randomBytes(4).toString("hex");
    await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [entity.id, "Modal Test Person", `modal-${suffix}`, `modal-test-person-${suffix}`]);
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    await page.setViewportSize({ width: size.width, height: size.height });

    await page.goto(`/admin/people/${entity.id}`);
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Modal Renamed Person");
    // One edit: the save bar's "Save 1 change". A new name changes the address, so the server asks for the review.
    const opener = page.getByRole("button", { name: "Save 1 change" });
    await opener.click();

    const modal = page.getByRole("dialog", { name: "Review the changes" });
    await expect(modal).toBeVisible();
    // Focus starts on the main action, inside the modal.
    await expect(modal.getByRole("button", { name: /^Save/ })).toBeFocused();
    // The page behind is inert: a click on its link does nothing, and no field takes focus.
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeDisabled();
    expect(await page.evaluate(() => document.querySelector("dialog")?.matches(":modal"))).toBe(true);
    // The rail's "Shows" link is behind the modal.
    const behind = page.getByRole("navigation", { name: "Admin", exact: true }).getByRole("link", { name: "Shows" });
    await expect(behind).not.toBeFocused();
    await behind.click({ force: true });
    await expect(page).toHaveURL(new RegExp(`/admin/people/${entity.id}$`));
    await expect(modal).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(opener).toBeFocused();

    // The × closes it too.
    await opener.click();
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: "Close" }).click();
    await expect(modal).toBeHidden();
  });
}

// Chrome cannot cancel a second Escape: the dialog closes by itself. While a preview or a save
// runs, the modal must open again, so its errors are never in a hidden dialog.
for (const phase of ["Making the preview…", "the save"]) {
  test(`Escape twice during ${phase} keeps the modal open`, async ({ page, context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
    const suffix = randomBytes(4).toString("hex");
    await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [entity.id, "Modal Test Person", `modal-${suffix}`, `modal-test-person-${suffix}`]);
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);

    // While `gate` is set, the server actions (the draft's keep, the preview, the save) wait.
    let gate: Promise<void> | null = null;
    let release: () => void = () => {};
    let held = 0;
    const hold = () => {
      gate = new Promise<void>((resolve) => (release = resolve));
    };
    await page.route(`**/admin/people/${entity.id}`, async (route) => {
      if (route.request().method() === "POST" && gate) {
        held++;
        await gate;
      }
      await route.continue();
    });

    await page.goto(`/admin/people/${entity.id}`);
    // A renamed person and a new note make a draft of two edits: its review asks the server for a preview.
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Modal Renamed Person");
    await page.getByRole("button", { name: "Add a note" }).click();
    await page.getByRole("textbox", { name: "Text of note 1" }).fill("An invented note.");
    if (phase !== "the save") hold();
    await page.getByRole("button", { name: "Review and save" }).click();
    const modal = page.getByRole("dialog", { name: "Review the changes" });
    await expect(modal).toBeVisible();

    if (phase === "the save") {
      // The preview is made: Save, and hold the save.
      const save = modal.getByRole("button", { name: /^Save/ });
      await expect(save).toBeEnabled();
      hold();
      await save.click();
    } else {
      await expect(modal.getByText("Making the preview…")).toBeVisible();
    }
    await expect.poll(() => held).toBeGreaterThan(0);
    await expect(modal.getByRole("button", { name: "Close" })).toBeDisabled();

    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    // Playwright's browser may cancel both Escapes. Close the dialog as Chrome does for a second one, with no cancel.
    await page.evaluate(() => document.querySelector("dialog")?.close());
    // Still open: the dialog closed, and the modal opened it again.
    await expect(modal).toBeVisible();
    expect(await page.evaluate(() => document.querySelector("dialog")?.matches(":modal"))).toBe(true);
    release();
  });
}

// An incomplete evidence choice keeps the lyric review open: no preview, Save waits, and the
// preview comes back once the choice is complete.
test("the lyric review stays open while the evidence is incomplete", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const work = await seedBookText();
  const recordingId = await entity("RECORDING");
  await query(`INSERT INTO recordings (id, "showId", "updatedAt") VALUES ($1, $2, now())`, [recordingId, work.showId]);

  await page.goto(`/admin/works/${work.workId}/lyrics`);
  const words = page.getByRole("textbox", { name: "Words at place 1" });
  await waitForHydration(words);
  await words.fill("line one of verse 1, changed");
  const opener = page.getByRole("button", { name: /^Review and save \(\d+\)$/ });
  await opener.click();
  const modal = page.getByRole("dialog", { name: "Review the changes" });
  const save = modal.getByRole("button", { name: /^Save \d+ changes?$/ });
  await expect(save).toBeEnabled();

  // The source option has no ID yet: the modal stays, the problem shows in it, the preview is gone, Save waits.
  await modal.getByRole("radio", { name: "A source, a recording or a contributor" }).check();
  await expect(modal).toBeVisible();
  await expect(modal.getByText("No preview yet.")).toBeVisible();
  await expect(modal.getByText("Enter the source ID as a whole number.")).toBeVisible();
  await expect(save).toBeDisabled();

  // A whole number makes the preview again; a typed value that is not one takes it away again.
  await modal.getByLabel("Kind").selectOption("recording");
  const id = modal.getByLabel("Recording ID");
  await id.fill("12x");
  await expect(modal).toBeVisible();
  await expect(save).toBeDisabled();
  await id.fill(String(recordingId));
  await expect(save).toBeEnabled();
  await expect(modal.getByText("No preview yet.")).toHaveCount(0);

  await save.click();
  await expect(modal).toBeHidden();
  await expect.poll(async () => (await query<{ wording: string }>(`SELECT wording FROM version_passages WHERE "versionId" = $1 AND position = 1`, [work.book]))[0].wording).toBe("line one of verse 1, changed");
});
