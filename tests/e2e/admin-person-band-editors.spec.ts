import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function seed(kind: "PERSON" | "BAND", name: string): Promise<number> {
  const [row] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ($1::"EntityKind") RETURNING id`, [kind]);
  if (kind === "PERSON") await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, $2, $3, now())`, [row.id, name, `key-${randomBytes(4).toString("hex")}`]);
  else await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [row.id, name]);
  return row.id;
}

async function expectCleanPage(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test.describe("person and band editors", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  test("the person editor loads without violations, saves a change, and lists it with an Undo link", async ({ page }) => {
    const name = `Test Person ${randomBytes(4).toString("hex")}`;
    const id = await seed("PERSON", name);
    await page.goto(`/admin/people/${id}/edit`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
    await expectCleanPage(page);

    await page.getByRole("button", { name: "Add an other name" }).click();
    await page.getByRole("textbox", { name: "Other name 1" }).fill("Tex");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("link", { name: /Undo/ }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Other name 1" })).toHaveValue("Tex");
  });

  test("the band editor loads without violations, saves a change, and lists it with an Undo link", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}/edit`);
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

  test("a member with no person is refused with a message", async ({ page }) => {
    const id = await seed("BAND", `Test Band ${randomBytes(4).toString("hex")}`);
    await page.goto(`/admin/bands/${id}/edit`);
    await page.getByRole("button", { name: "Add a member" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Every member needs a person." })).toBeVisible();
  });
});
