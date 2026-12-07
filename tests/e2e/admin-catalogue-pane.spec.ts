import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { checkPage, expectCleanHere } from "../support/public-page";
import { entity } from "../support/show-builder";

// HSA-435: the catalogue's list pane beside the record. Six tabs, a list that keeps its search and
// scroll while the user picks one row after another, "+ New" in the record pane, and the Lists tab
// with its evidence in the save bar. Invented data only.

const SIZES = [
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
] as const;

async function seedBands(count: number) {
  const tag = randomBytes(4).toString("hex");
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    const name = `Invented Pane ${tag} ${String(i).padStart(2, "0")}`;
    names.push(name);
    await query(`INSERT INTO bands (id, name, "updatedAt") VALUES ($1, $2, now())`, [await entity("BAND"), name]);
  }
  return { tag, names };
}

test.describe("the catalogue list pane (HSA-435)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The panes sit side by side from 900 px.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  for (const size of SIZES) {
    test(`has six tabs, and a tap on a row swaps the record and keeps the search and the scroll, at ${size.width} px`, async ({ page }) => {
      await page.setViewportSize(size);
      const seeded = await seedBands(30);
      await page.goto(`/admin/bands?q=${seeded.tag}`);

      const tabs = page.getByRole("navigation", { name: "Catalogue" });
      await expect(tabs.getByRole("link")).toHaveText(["Works", "People", "Bands", "Places", "Sources", "Lists"]);
      await expect(tabs.getByRole("link", { name: "Bands" })).toHaveAttribute("aria-current", "page");

      const list = page.getByRole("complementary", { name: "List" });
      const box = list.getByRole("searchbox");
      await expect(box).toHaveValue(seeded.tag);
      await expect(list.getByRole("link", { name: seeded.names[0], exact: true })).toBeVisible();
      await expectCleanHere(page, `/admin/bands with the list pane at ${size.width} px`);

      // Mark the pane and scroll it, then pick a row far down.
      await list.evaluate((el) => {
        el.setAttribute("data-same-node", "yes");
        el.scrollTop = 600;
      });
      const pick = list.getByRole("link", { name: seeded.names[20], exact: true });
      await pick.scrollIntoViewIfNeeded();
      const before = await list.evaluate((el) => el.scrollTop);
      expect(before).toBeGreaterThan(0);
      await pick.click();
      await expect(page).toHaveURL(new RegExp(`/admin/bands/\\d+\\?q=${seeded.tag}`));
      await expect(page.getByRole("heading", { level: 1, name: `Edit ${seeded.names[20]}` })).toBeVisible();

      // The same pane, the same search, the same scroll.
      await expect(list).toHaveAttribute("data-same-node", "yes");
      await expect(box).toHaveValue(seeded.tag);
      await expect(list.getByRole("link", { name: seeded.names[20], exact: true })).toHaveAttribute("aria-current", "page");
      expect(await list.evaluate((el) => el.scrollTop)).toBe(before);

      // A second pick swaps the record again.
      await list.getByRole("link", { name: seeded.names[21], exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: `Edit ${seeded.names[21]}` })).toBeVisible();
      await expect(list).toHaveAttribute("data-same-node", "yes");
      await expectCleanHere(page, `a band beside its list at ${size.width} px`);
    });
  }

  test("every tab is clean at 1440 px and at phone width (axe, no sideways scroll)", async ({ page }) => {
    for (const path of ["/admin/works", "/admin/people", "/admin/bands", "/admin/places", "/admin/sources", "/admin/lists", "/admin/lists/set-types", "/admin/bands?new=1"]) {
      await checkPage(page, path);
    }
  });

  test("every tab opens its list, and Places offers the Most shows sort", async ({ page }) => {
    await page.goto("/admin/works");
    for (const [tab, path] of [["People", "people"], ["Bands", "bands"], ["Places", "places"], ["Sources", "sources"], ["Lists", "lists"], ["Works", "works"]] as const) {
      await page.getByRole("navigation", { name: "Catalogue" }).getByRole("link", { name: tab, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/${path}$`));
      await expect(page.getByRole("navigation", { name: "Catalogue" }).getByRole("link", { name: tab, exact: true })).toHaveAttribute("aria-current", "page");
    }
    await page.goto("/admin/places");
    await expect(page.getByRole("combobox", { name: "Sort by" }).getByRole("option", { name: "Most shows" })).toHaveCount(1);
    await page.goto("/admin/works");
    await expect(page.getByRole("combobox", { name: "Sort by" }).getByRole("option", { name: "Most shows" })).toHaveCount(0);
  });

  test("a band row shows its show count and its colour bar", async ({ page }) => {
    const seeded = await seedBands(1);
    await page.goto(`/admin/bands?q=${seeded.tag}`);
    const row = page.getByRole("complementary", { name: "List" }).getByRole("listitem").filter({ hasText: seeded.names[0] });
    await expect(row).toContainText("0 shows");
    await expect(row).toHaveClass(/band-stripe/);
  });

  test("+ New and the no-match line open the new record in the record pane", async ({ page }) => {
    await page.goto("/admin/bands");
    await page.getByRole("link", { name: "+ New band" }).click();
    await expect(page.getByRole("region", { name: "New band" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "List" })).toBeVisible();

    const name = `Invented Nomatch ${randomBytes(4).toString("hex")}`;
    await page.getByRole("searchbox").fill(name);
    await page.getByRole("link", { name: "Make it as a new band instead" }).click();
    const form = page.getByRole("region", { name: "New band" });
    await expect(form.getByRole("textbox", { name: "Name" })).toHaveValue(name);
    await form.getByRole("button", { name: "Save the new band" }).click();
    await expect(page).toHaveURL(/\/admin\/bands\/\d+/);
    await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
  });

  test("Lists is a tab: a value saves at once, with the evidence from the bar", async ({ page }) => {
    await page.goto("/admin/lists");
    const list = page.getByRole("complementary", { name: "List" });
    await list.getByRole("link", { name: "Set types" }).click();
    await expect(page).toHaveURL(/\/admin\/lists\/set-types$/);
    await expect(page.getByText("Evidence for every change on this list:")).toBeVisible();
    await expectCleanHere(page, "the Set types list beside the list pane");

    const name = `Invented set type ${randomBytes(4).toString("hex")}`;
    await page.getByRole("form", { name: "Add a set type" }).getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await page.getByRole("textbox", { name: "Display name (optional)" }).last().fill(name);
    await page.getByRole("button", { name: "Add set type" }).click();
    await expect.poll(async () => (await query(`SELECT 1 FROM set_types WHERE name = $1`, [name])).length).toBe(1);
    await expect(list).toBeVisible();
  });
});
