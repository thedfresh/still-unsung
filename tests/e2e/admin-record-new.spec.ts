import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

// HSA-401: "+ New …" on the admin list pages. One smoke test (HSA-472), for the song: the title only,
// one save, then the new song's editor, and the list finds it. Every kind, the blank-name refusal and
// the Undo are in `tests/db/new-record.test.ts`, which also checks that the list finds each new kind
// by name. The form's words and refusal are in `new-record-form.test.tsx`. The 404 of an unknown
// source ID is in `tests/db/admin-proxy.test.ts`. Invented data only; the name carries a random tag.

test("makes a song with only its title and opens its editor", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  // A new song takes the usual work kind.
  await query(`INSERT INTO work_kinds (name, "tickedByDefault") VALUES ('song', true) ON CONFLICT DO NOTHING`);
  const name = `Invented song ${randomBytes(4).toString("hex")}`;

  await page.goto("/admin/works");
  await page.getByRole("link", { name: "+ New song" }).click();
  const form = page.getByRole("region", { name: "New song" });
  await form.getByRole("textbox", { name: "Title" }).fill(name);
  await form.getByRole("button", { name: "Save the new song" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
  const [stored] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [name]);
  expect(page.url()).toMatch(new RegExp(`/admin/works/${stored.id}$`));

  // The list finds the new record by its name.
  await page.goto(`/admin/works?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("link", { name })).toBeVisible();
});
