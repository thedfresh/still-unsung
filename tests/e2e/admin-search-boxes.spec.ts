import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { entity } from "../support/show-builder";

// HSA-406: an admin list narrows as you type and remembers its search. A record picker shows matches
// as you type, and each match is picked by keyboard or click. The public lists are in
// search-boxes.spec.ts. Invented data only.

async function seedBands() {
  const tag = randomBytes(4).toString("hex");
  const names = { alpha: `Invented Alpha ${tag}`, beta: `Invented Beta ${tag}` };
  for (const name of Object.values(names)) await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [await entity("BAND"), name]);
  return { tag, names };
}

test.describe("an admin list narrows as you type and remembers its search (HSA-406)", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the box and the list agree after Back and after coming back by the address; × clears the search", async ({ page }) => {
    const seeded = await seedBands();
    await page.goto("/admin/bands");
    const box = page.getByRole("searchbox", { name: "Search by name" });
    const alpha = page.getByRole("link", { name: seeded.names.alpha, exact: true });
    const beta = page.getByRole("link", { name: seeded.names.beta, exact: true });

    await box.fill(seeded.tag);
    await expect(alpha).toBeVisible();
    await expect(beta).toBeVisible();
    await box.fill(seeded.names.alpha);
    await expect(page).toHaveURL(/q=Invented\+Alpha/);
    await expect(beta).toHaveCount(0);

    // Open a record and come back with Back: the search is still in the box and the list.
    await alpha.click();
    await expect(page).toHaveURL(/\/admin\/bands\/\d+/);
    await page.goBack();
    await expect(box).toHaveValue(seeded.names.alpha);
    await expect(alpha).toBeVisible();
    await expect(beta).toHaveCount(0);

    // Come back by the list's own address: the last search returns to the address, the box and the list.
    await page.goto("/admin/bands");
    await expect(page).toHaveURL(/q=Invented\+Alpha/);
    await expect(box).toHaveValue(seeded.names.alpha);
    await expect(alpha).toBeVisible();
    await expect(beta).toHaveCount(0);

    // The × clears the search and the remembered one.
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(box).toHaveValue("");
    await expect(page).not.toHaveURL(/q=/);
    await page.goto("/admin/bands");
    await expect(box).toHaveValue("");
    await expect(page).not.toHaveURL(/q=/);
  });

  test("a record picker shows matches as you type; the arrow keys and Enter pick one, a click picks one, and + new is the last choice", async ({ page }) => {
    const seeded = await seedBands();
    await query(`INSERT INTO show_types (name) VALUES ('Public performance') ON CONFLICT (name) DO NOTHING`);
    await page.goto("/admin/shows");
    const open = async (): Promise<ReturnType<Page["getByRole"]>> => {
      await page.getByRole("link", { name: "+ New show" }).click();
      return page.getByRole("region", { name: "New show" });
    };

    // By keyboard: no Search button, the list opens as you type.
    let form = await open();
    await form.getByRole("button", { name: "Find band" }).click();
    let box = form.getByRole("combobox", { name: "Search band by name" });
    await box.fill(seeded.names.alpha);
    const list = form.getByRole("listbox", { name: "Matching band" });
    // The stored band, then "+ new band" last.
    await expect(list.getByRole("option")).toHaveCount(2);
    await expect(list.getByRole("option").last()).toHaveText(`+ new band: ${seeded.names.alpha}`);
    await box.press("ArrowDown");
    await expect(box).toHaveAttribute("aria-activedescendant", /.+/);
    await box.press("Enter");
    await expect(form.getByRole("link", { name: seeded.names.alpha })).toBeVisible();
    await expect(list).toHaveCount(0);

    // By click.
    await page.reload();
    form = await open();
    await form.getByRole("button", { name: "Find band" }).click();
    box = form.getByRole("combobox", { name: "Search band by name" });
    await box.fill(seeded.names.beta);
    await expect(form.getByRole("option")).toHaveCount(2);
    await form.getByRole("option", { name: new RegExp(`^${seeded.names.beta}`) }).click();
    await expect(form.getByRole("link", { name: seeded.names.beta })).toBeVisible();

    // Escape closes the list; the typed name still offers "+ new".
    await page.reload();
    form = await open();
    await form.getByRole("button", { name: "Find place" }).click();
    box = form.getByRole("combobox", { name: "Search place by name" });
    const placeName = `Invented Hall ${seeded.tag}`;
    await box.fill(placeName);
    await expect(form.getByRole("option", { name: `+ new place: ${placeName}` })).toBeVisible();
    await box.press("Escape");
    await expect(form.getByRole("listbox", { name: "Matching place" })).toHaveCount(0);
    await box.fill(`${placeName}!`);
    await form.getByRole("option", { name: `+ new place: ${placeName}!` }).click();
    await expect(form.getByText(`${placeName}! (new place)`)).toBeVisible();
  });
  test("Enter in a record picker with no match chosen does not submit the form around it", async ({ page, context }) => {
    const seeded = await seedBands();
    await query(`INSERT INTO show_types (name) VALUES ('Public performance') ON CONFLICT (name) DO NOTHING`);
    await page.goto("/admin/shows");
    await page.getByRole("link", { name: "+ New show" }).click();
    const form = page.getByRole("region", { name: "New show" });
    await form.getByRole("button", { name: "Find band" }).click();
    const box = form.getByRole("combobox", { name: "Search band by name" });
    await box.fill(seeded.names.alpha);
    await box.press("Enter");
    // Nothing is saved: the form and the box are still open, and no show was made.
    await expect(form).toBeVisible();
    await expect(box).toBeVisible();
    // Each test signs in as its own admin: no change saved by this one is a check that other tests
    // running at the same time cannot upset.
    const token = (await context.cookies()).find((cookie) => cookie.name === "authjs.session-token")?.value;
    const saved = await query(`SELECT 1 FROM changesets c JOIN sessions s ON s."userId" = c."userId" WHERE s."sessionToken" = $1`, [token]);
    expect(saved).toHaveLength(0);
  });
});
