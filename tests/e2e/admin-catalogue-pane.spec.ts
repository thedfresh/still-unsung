import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { checkPage, expectCleanHere } from "../support/public-page";
import { seedLyricWork } from "../support/lyric-work-seed";
import { addNote, entity, row } from "../support/show-builder";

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

  test("never stores the record's own query: after + New and a search, the Bands tab restores the search only (item 1)", async ({ page }) => {
    const seeded = await seedBands(2);
    await page.goto("/admin/bands");
    await page.getByRole("link", { name: "+ New band" }).click();
    await expect(page.getByRole("region", { name: "New band" })).toBeVisible();
    await page.getByRole("searchbox").fill(seeded.tag);
    // The search keeps the open form in the address.
    await expect(page).toHaveURL(new RegExp(`new=1`));
    await expect(page).toHaveURL(new RegExp(`q=${seeded.tag}`));

    await page.getByRole("navigation", { name: "Catalogue" }).getByRole("link", { name: "Bands", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/bands\\?q=${seeded.tag}$`));
    await expect(page.getByRole("region", { name: "New band" })).toHaveCount(0);
  });

  test("a search keeps the params of the record page: ?merged= on a band (item 2)", async ({ page }) => {
    const seeded = await seedBands(2);
    const [{ id }] = await query<{ id: number }>(`SELECT id FROM bands WHERE name = $1`, [seeded.names[0]]);
    await page.goto(`/admin/bands/${id}?merged=7`);
    await page.getByRole("searchbox").fill(seeded.tag);
    await expect(page).toHaveURL(new RegExp(`/admin/bands/${id}\\?.*q=${seeded.tag}`));
    expect(new URL(page.url()).searchParams.get("merged")).toBe("7");
    await expect(page.getByRole("heading", { level: 1, name: `Edit ${seeded.names[0]}` })).toBeVisible();
  });

  test("the lyrics page folds the list to a strip at 1180 px, keeps ?show= and ?row= when the list is opened and searched (items 2 and 6)", async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    const work = await seedLyricWork();
    const address = `/admin/works/${work.workId}/lyrics?show=${work.showId}&row=seg-${work.segmentId}`;
    await page.goto(address);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Lyrics of ${work.title}`);

    const list = page.getByRole("complementary", { name: "List" });
    expect((await list.boundingBox())?.width).toBeLessThan(80);
    await expect(page.getByRole("searchbox")).toBeHidden();
    expect((await page.getByRole("main").boundingBox())?.width).toBeGreaterThan(1000);
    await expectCleanHere(page, "the lyrics page with the list folded at 1180 px");

    await page.getByRole("button", { name: "Show the list" }).click();
    await expect(page.getByRole("searchbox")).toBeVisible();
    await page.getByRole("searchbox").fill("zzz");
    await expect(page).toHaveURL(/q=zzz/);
    const params = new URL(page.url()).searchParams;
    expect(params.get("show")).toBe(String(work.showId));
    expect(params.get("row")).toBe(`seg-${work.segmentId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Lyrics of ${work.title}`);
  });

  test("Back after two row picks returns to the first record with the same list, search and scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const seeded = await seedBands(30);
    await page.goto(`/admin/bands?q=${seeded.tag}`);
    const list = page.getByRole("complementary", { name: "List" });
    await list.evaluate((el) => el.setAttribute("data-same-node", "yes"));
    await list.getByRole("link", { name: seeded.names[3], exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Edit ${seeded.names[3]}` })).toBeVisible();
    await list.getByRole("link", { name: seeded.names[4], exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Edit ${seeded.names[4]}` })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: `Edit ${seeded.names[3]}` })).toBeVisible();
    await expect(list).toHaveAttribute("data-same-node", "yes");
    await expect(page.getByRole("searchbox")).toHaveValue(seeded.tag);
    await expect(list.getByRole("link", { name: seeded.names[3], exact: true })).toHaveAttribute("aria-current", "page");
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/admin/bands\\?q=${seeded.tag}$`));
    await expect(list).toHaveAttribute("data-same-node", "yes");
  });

  test("the deleted line shows at the top of the list pane, with its Undo", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const tag = randomBytes(4).toString("hex");
    const id = await entity("BAND");
    await row("bands", ["id", "name"], [id, `Invented Band ${tag}`]);
    await addNote(`A remark ${tag}`, false, id);
    await page.goto(`/admin/bands/${id}`);
    await page.getByRole("button", { name: "Delete this band…" }).click();
    await page.getByRole("dialog", { name: "Delete this band" }).getByRole("button", { name: `Delete the band "Invented Band ${tag}"` }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/bands\\?deleted=\\d+$`));

    const line = page.getByRole("complementary", { name: "List" }).getByRole("status").filter({ hasText: "Deleted" });
    await expect(line).toContainText(`Deleted the band "Invented Band ${tag}"`);
    await expect(line.getByRole("link", { name: `Undo the delete of the band "Invented Band ${tag}"` })).toBeVisible();
    await expectCleanHere(page, "the list pane with the deleted line");
  });

  test("a Lists save names the evidence chosen in the bar", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const source = await entity("SOURCE");
    await row("sources", ["id", "key", "title"], [source, `pane-evidence-${tag}`, `Invented Source ${tag}`]);
    await page.goto("/admin/lists/set-types");

    await page.getByText("Evidence for every change on this list:").click();
    await page.getByRole("radio", { name: "A source, a recording or a contributor" }).check();
    await page.getByRole("textbox", { name: "Source ID" }).fill(String(source));
    await page.getByRole("textbox", { name: "Page or time (optional)" }).fill("p. 7");
    // Close the picker: the bar keeps the choice.
    await page.getByText("Evidence for every change on this list:").click();

    const name = `Invented set type ${tag}`;
    await page.getByRole("form", { name: "Add a set type" }).getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await page.getByRole("textbox", { name: "Display name (optional)" }).last().fill(name);
    await page.getByRole("button", { name: "Add set type" }).click();
    await expect.poll(async () => (await query(`SELECT 1 FROM set_types WHERE name = $1`, [name])).length).toBe(1);
    const stored = await query<{ sourceId: number | null; place: string | null; ownKnowledge: boolean }>(
      `SELECT "sourceId", place, "ownKnowledge" FROM changesets WHERE "sourceId" = $1`,
      [source],
    );
    expect(stored).toEqual([{ sourceId: source, place: "p. 7", ownKnowledge: false }]);
  });
});
