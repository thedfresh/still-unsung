import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expectCleanPage } from "../support/clean-page";
import { saveFrameDraft } from "../support/record-editor-e2e";

async function seed(kind: "PERSON" | "BAND", name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]);
  if (kind === "PERSON") await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [row.id, name, `key-${randomBytes(4).toString("hex")}`]);
  else await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [row.id, name]);
  return row.id;
}

test.describe("person and band editors", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the person editor loads without violations, saves a change, and lists it with an Undo link", async ({ page }) => {
    const name = `Test Person ${randomBytes(4).toString("hex")}`;
    const id = await seed("PERSON", name);
    await page.goto(`/admin/people/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Add an other name" }).click();
    await page.getByRole("textbox", { name: "Other name 1" }).fill("Tex");
    await saveFrameDraft(page);
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Other name 1" })).toHaveValue("Tex");
  });

  test("the band editor loads without violations, saves a change, and lists it with an Undo link", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);
    await expectCleanPage(page);

    await page.getByRole("textbox", { name: /^Display name/ }).fill("The Test Band");
    await page.getByRole("button", { name: "Add a member" }).click();
    await expect(page.getByRole("textbox", { name: "Year of member 1", exact: true })).toBeVisible();
    await expectCleanPage(page);
    await page.getByRole("button", { name: "Remove member 1" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Display name/ })).toHaveValue("The Test Band");
  });

  /** A band with one member dated 1977 to 1978, and shows in 1975 and 1977. */
  async function seedBandOverTime() {
    const tag = randomBytes(4).toString("hex");
    const bandId = await seed("BAND", `Time Band ${tag}`);
    const dated = await seed("PERSON", `Dora Dated ${tag}`);
    const [entry] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('LINEUP_ENTRY') RETURNING id`);
    await query(`INSERT INTO lineup_entries (id, "personId", "bandId", "dateYear", "dateEndYear", "updatedAt") VALUES ($1, $2, $3, 1977, 1978, now())`, [entry.id, dated, bandId]);
    const showType = (await query<{ id: number }>(`INSERT INTO show_types (name) VALUES ($1) RETURNING id`, [`Concert ${tag}`]))[0].id;
    for (const year of [1975, 1977]) {
      const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('SHOW') RETURNING id`);
      await query(`INSERT INTO shows (id, "dateYear", "bandId", "showTypeId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [row.id, year, bandId, showType]);
    }
    return { bandId, tag };
  }


  // The projects run this at phone, tablet and desktop widths.
  test("the band editor draws the strip and lists the shows outside the members' dates", async ({ page }) => {
    const { bandId } = await seedBandOverTime();
    await page.goto(`/admin/bands/${bandId}`);
    await expect(page.getByRole("heading", { name: "Who was in the band over time" })).toBeVisible();
    await expect(page.getByRole("group", { name: /Members over time/ })).toBeVisible();
    await expect(page.getByText("1 show of the band is outside every member's dates.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Show of 1975" })).toBeVisible();
    await expect(page.getByText("1975: 1 show")).toBeVisible();
    // The page itself never scrolls sideways: only the strip does.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectCleanPage(page);
  });

  test("a date change says in the review how many shows it touches; a new person is made in the same save", async ({ page }) => {
    const { bandId, tag } = await seedBandOverTime();
    await page.goto(`/admin/bands/${bandId}`);
    await page.getByRole("textbox", { name: "Year of member 1", exact: true }).fill("1978");
    await page.getByRole("textbox", { name: "Year of member 1", exact: true }).blur();
    await page.getByRole("button", { name: "Add a member" }).click();
    await page.getByRole("button", { name: "Find person of member 2" }).click();
    const name = `Newcomer ${tag}`;
    await page.getByRole("combobox", { name: /Search person of member 2/ }).fill(name);
    await page.getByRole("option", { name: `+ new person: ${name}` }).click();
    await expect(page.getByText(`${name} (new person)`)).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/This change gives \d+ shows? of the band another lineup/)).toBeVisible();
    await page.getByRole("button", { name: /^Save \d+ changes?$/ }).click();
    await expect.poll(async () => (await query(`SELECT 1 FROM people WHERE name = $1`, [name])).length).toBe(1);
  });

  test("the person editor links each band to its editor", async ({ page }) => {
    const { bandId, tag } = await seedBandOverTime();
    const [person] = await query<{ id: number }>(`SELECT p.id FROM people p JOIN lineup_entries l ON l."personId" = p.id WHERE l."bandId" = $1`, [bandId]);
    await page.goto(`/admin/people/${person.id}`);
    await page.getByRole("link", { name: /^Edit the band:/ }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/bands/${bandId}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`Time Band ${tag}`);
  });

  test("a member with no person is refused with a message", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}`);
    await page.getByRole("button", { name: "Add a member" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Every member needs a person." })).toBeVisible();
  });
});
