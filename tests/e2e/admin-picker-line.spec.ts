import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { waitForHydration } from "../support/hydrated";
import { seedBookText, seedLyricWork } from "../support/lyric-work-seed";
import { saveFrameDraft } from "../support/record-editor-e2e";
import { listValue } from "../support/show-builder";

// HSA-513: every picker of the admin draws the one picker line. A passage is picked on it, and a
// credit makes a new person with "+ New". The picker's rules are in record-picker.test.tsx and
// choice-picker.test.tsx; the save of a new person in tests/db/new-person.test.ts. Invented data only.

test.describe("the picker line", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("picks the passage of a place on the lyric page", async ({ page }) => {
    const work = await seedBookText();
    await page.goto(`/admin/works/${work.workId}/lyrics`);
    // Part 3 sings verse 3; it becomes a repeat of verse 2. (A pick that changes the order of first
    // use makes the page propose new labels, so this one keeps every label.)
    const line = page.locator('[data-picker="passage of part 3"]');
    await expect(line).toContainText("verse 3");

    const find = line.getByRole("button", { name: "Find passage of part 3" });
    // A click before the page hydrates is lost: wait until the button is live.
    await waitForHydration(find);
    await find.click();
    // The search opens in place with the cursor in it, and lists every passage before any typing.
    const search = line.getByRole("combobox", { name: "Search passage of part 3" });
    await expect(search).toBeFocused();
    const list = line.getByRole("listbox", { name: "Matching passage of part 3" });
    await expect(list.getByRole("option")).toHaveCount(4);
    await search.fill("2");
    await list.getByRole("option", { name: /^verse 2/ }).click();

    // The line shows the pick, the focus is back on its button, and the draft holds the change.
    await expect(find).toBeFocused();
    await expect(line).toContainText("verse 2");
    await expect(page.getByRole("button", { name: /^Review and save \([1-9]\d*\)$/ })).toBeVisible();
  });

  test("a credit makes a new person with + New, saved with the credit", async ({ page }) => {
    const work = await seedLyricWork();
    // A credit needs a role; the new credit takes the first one.
    await listValue("credit_roles", "name", "words");
    const name = `Invented Lyricist ${randomBytes(4).toString("hex")}`;
    await page.goto(`/admin/works/${work.workId}`);

    const add = page.getByRole("button", { name: "Add a credit" });
    await waitForHydration(add);
    await add.click();
    await page.getByRole("button", { name: /^Find person of credit \d+$/ }).last().click();
    await page.getByRole("combobox", { name: /^Search person of credit \d+ by name$/ }).fill(name);
    await page.getByRole("option", { name: `+ New person: ${name}` }).click();
    await expect(page.getByText(`${name} (new person)`)).toBeVisible();

    // The new person and the credit are two changes of one save.
    await saveFrameDraft(page);
    await page.getByRole("dialog", { name: "Review the changes" }).getByRole("button", { name: "Save 2 changes" }).click();
    await expect
      .poll(async () => (await query<{ name: string }>(`SELECT p.name FROM credits c JOIN people p ON p.id = c."personId" WHERE c."workId" = $1`, [work.workId])).map((row) => row.name))
      .toContain(name);
  });
});
