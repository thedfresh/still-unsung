import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { openGroup } from "../support/record-editor-e2e";

// HSA-505: the one text editor. `[[` suggests a record and Enter writes its wikilink; a link that
// matches no record is listed before the save, with a button that selects it. The other states of
// the editor and of the × are in `text-editor.test.tsx` and `close-button.test.tsx`. One smoke test,
// at the tablet and the desktop size. Invented data only.

test("the page text suggests a record after [[, and lists a link that matches no record", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  const suffix = randomBytes(4).toString("hex");
  const name = `Zeta Editor Person ${suffix}`;
  const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
  await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [entity.id, name, `zeta-${suffix}`, `zeta-editor-person-${suffix}`]);
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);

  await page.goto(`/admin/people/${entity.id}`);
  // A person's page text is the "Page text" card (HSA-536).
  await openGroup(page, "Page text");
  const text = page.getByRole("textbox", { name: /^Page text/ });
  await text.click();
  await text.pressSequentially(`Heard with [[${name}`);
  await page.getByRole("option", { name: new RegExp(name) }).click();
  await expect(text).toHaveValue(`Heard with [[person:${name}]]`);

  // A link to no record is listed, and "Fix it" selects it in the text.
  await text.pressSequentially(" and [[song:Nothing Like This Song]]");
  const notice = page.getByRole("status").filter({ hasText: "matches no record" });
  await expect(notice).toContainText("[[song:Nothing Like This Song]]");
  await notice.getByRole("button", { name: "Fix it: [[song:Nothing Like This Song]]" }).click();
  await expect(text).toBeFocused();
  expect(await text.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("[[song:Nothing Like This Song]]");
  await expectCleanPage(page);
});
