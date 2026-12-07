import { randomBytes } from "node:crypto";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { addShow, entity, freeDate, row } from "../support/show-builder";

// HSA-411: a public page flags only "possible" (and "not known"). A probable value reads as a
// firm one. The admin keeps every value. Invented data only.

async function seedBill() {
  const tag = randomBytes(4).toString("hex");
  const { year, month, day } = await freeDate();
  const showId = await addShow({ slug: `certainty-${tag}`, year, month, day });
  const acts = { probable: `Alpha Act ${tag}`, possible: `Beta Act ${tag}` };
  let position = 1;
  for (const [certainty, name] of [["PROBABLE", acts.probable], ["POSSIBLE", acts.possible]]) {
    const personId = await entity("PERSON");
    await row("people", ["id", "name", "key"], [personId, name, `certainty-${personId}-${tag}`]);
    const billId = await entity("BILL_ENTRY");
    await row("bill_entries", ["id", "showId", "actPersonId", "role", "position"], [billId, showId, personId, "CO_BILL", position++]);
    await query(`UPDATE bill_entries SET certainty = $2::"Certainty" WHERE id = $1`, [billId, certainty]);
  }
  return { showId, slug: `certainty-${tag}`, acts };
}

test.describe("certainty words on public pages (HSA-411)", () => {
  test("a probable bill entry shows no word and a possible one shows 'possible'", async ({ page }) => {
    const seeded = await seedBill();
    await page.goto(`/shows/${seeded.slug}`);
    const bill = page.getByText(`Bill: `).first();
    await expect(bill).toContainText(`${seeded.acts.probable} (co-bill)`);
    await expect(bill).toContainText(`${seeded.acts.possible} (co-bill, possible)`);
    await expect(page.getByText("probable", { exact: false })).toHaveCount(0);
  });

  test("the admin editor still shows probable", async ({ page, context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The show editor runs at desktop width.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    const seeded = await seedBill();
    await page.goto(`/admin/shows/${seeded.showId}`);
    await expect(page.getByRole("combobox", { name: `Certainty of ${seeded.acts.probable}` })).toHaveValue("PROBABLE");
    await expect(page.getByRole("combobox", { name: `Certainty of ${seeded.acts.probable}` }).getByRole("option", { name: "Probable" })).toBeAttached();
  });
});
