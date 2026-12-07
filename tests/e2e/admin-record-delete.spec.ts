import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser, seedUser, uniqueEmail } from "../support/auth-fixtures";
import { checkPage, expectCleanHere } from "../support/public-page";
import { addNote, addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-402: "Delete this …" in the work, person, band, place and source editors. The review lists
// what goes with the record by kind and count, or what blocks it with links; one save deletes it
// all; the record list says what went, with an Undo link to the change. Also the users page's
// confirm step. Invented data only.

interface Seeded {
  id: number;
  name: string;
  goes: string;
}

/** One record of each kind, with one part of its own and a note. */
const KINDS: Array<{ path: string; table: string; noun: string; seed: (tag: string) => Promise<Seeded> }> = [
  {
    path: "works",
    table: "works",
    noun: "work",
    seed: async (tag) => {
      const id = await entity("WORK");
      await row("works", ["id", "title", "workKindId"], [id, `Wren ${tag}`, await songWorkKind()]);
      await row("passages", ["id", "workId", "label", "role"], [await entity("PASSAGE"), id, "verse 1", "VERSE"]);
      await addNote(`A remark ${tag}`, false, id);
      return { id, name: `work "Wren ${tag}"`, goes: "1 passage, 1 note" };
    },
  },
  {
    path: "people",
    table: "people",
    noun: "person",
    seed: async (tag) => {
      const id = await entity("PERSON");
      await row("people", ["id", "name", "key"], [id, `Heron ${tag}`, `record-delete-${tag}`]);
      await addNote(`A remark ${tag}`, false, id);
      return { id, name: `person "Heron ${tag}"`, goes: "1 note" };
    },
  },
  {
    path: "bands",
    table: "bands",
    noun: "band",
    seed: async (tag) => {
      const id = await entity("BAND");
      await row("bands", ["id", "name"], [id, `Invented Band ${tag}`]);
      await row("periods", ["id", "bandId", "name"], [await entity("PERIOD"), id, "Invented tour"]);
      await addNote(`A remark ${tag}`, false, id);
      return { id, name: `band "Invented Band ${tag}"`, goes: "1 period, 1 note" };
    },
  },
  {
    path: "places",
    table: "places",
    noun: "place",
    seed: async (tag) => {
      const id = await entity("PLACE");
      await row("places", ["id"], [id]);
      await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, `Invented Hall ${tag}`, 1]);
      await addNote(`A remark ${tag}`, false, id);
      return { id, name: `place "Invented Hall ${tag}"`, goes: "1 name, 1 note" };
    },
  },
  {
    path: "sources",
    table: "sources",
    noun: "source",
    seed: async (tag) => {
      const id = await entity("SOURCE");
      await row("sources", ["id", "key", "title"], [id, `record-delete-${tag}`, `Invented List ${tag}`]);
      await row("source_creators", ["sourceId", "position", "name", "creatorType"], [id, 1, "Invented Compiler", "author"], false);
      await addNote(`A remark ${tag}`, false, id);
      return { id, name: `source "Invented List ${tag}"`, goes: "1 creator, 1 note" };
    },
  },
];

const count = async (table: string, id: number) => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE id = $1`, [id]))[0].n;

/** Open the record's editor and its delete review. */
async function openDelete(page: Page, path: string, id: number, noun: string) {
  await page.goto(`/admin/${path}/${id}`);
  await page.getByRole("button", { name: `Delete this ${noun}…` }).click();
  return page.getByRole("dialog", { name: `Delete this ${noun}` });
}

test.describe("deleting a record from its editor (HSA-402)", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The admin editors run at desktop width; checkPage also checks the phone width.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });

  for (const kind of KINDS) {
    test(`${kind.noun}: lists what goes, deletes it in one save, says what went on the list, and Undo brings it back`, async ({ page }) => {
      const seeded = await kind.seed(randomBytes(4).toString("hex"));
      const review = await openDelete(page, kind.path, seeded.id, kind.noun);
      await expect(review).toContainText(`These go with it, in the same save: ${seeded.goes}.`);
      await expectCleanHere(page, `the ${kind.noun} editor with the delete review open`);

      await review.getByRole("button", { name: `Delete the ${seeded.name}` }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/${kind.path}\\?deleted=\\d+$`));
      await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toContainText(`Deleted the ${seeded.name}, with ${seeded.goes}.`);
      expect(await count(kind.table, seeded.id)).toBe(0);
      await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);

      await page.getByRole("link", { name: `Undo the delete of the ${seeded.name}` }).click();
      await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
      await page.getByRole("button", { name: "Confirm undo" }).click();
      await expect.poll(() => count(kind.table, seeded.id)).toBe(1);
    });
  }

  test("a work that a row plays cannot be deleted: the review names the row with a link to its show", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const seeded = await KINDS[0].seed(tag);
    const showId = await addShow({ slug: `record-delete-${tag}`, ...(await freeDate()) });
    const setId = await addSet(showId, await testSetType(tag));
    await addSegment(setId, "a", { workId: seeded.id });
    const review = await openDelete(page, "works", seeded.id, "work");
    const alert = review.getByRole("alert");
    await expect(alert).toContainText(`The ${seeded.name} cannot be deleted while these point at it:`);
    await expect(alert).toContainText("Move them to another record or delete them first.");
    await expect(alert).toContainText("1 row plays it:");
    await expect(alert.getByRole("link", { name: new RegExp(`^Wren ${tag}, `) })).toHaveAttribute("href", new RegExp(`^/admin/shows/${showId}#segment-\\d+$`));
    await expect(review.getByRole("button", { name: `Delete the ${seeded.name}` })).toBeDisabled();
    await expectCleanHere(page, "the work editor with a refused delete");
    await review.getByRole("button", { name: "Keep the work" }).click();
    await expect(review).toBeHidden();
    expect(await count("works", seeded.id)).toBe(1);
  });

  test("the users page asks before it removes a user", async ({ page }) => {
    const email = uniqueEmail("invented");
    await seedUser(email, "AGENT");
    await page.goto("/admin/users");
    await page.getByRole("button", { name: `Remove ${email}` }).click();
    const confirm = page.getByRole("dialog", { name: `Remove ${email}?` });
    await expect(confirm).toBeVisible();
    await expectCleanHere(page, "the users page with the confirm step open");
    // Escape closes the confirm step and removes no one.
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect((await query<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE email = $1`, [email]))[0].n).toBe(1);

    await page.getByRole("button", { name: `Remove ${email}` }).click();
    await confirm.getByRole("button", { name: "Keep the user" }).click();
    await expect(confirm).toBeHidden();
    expect((await query<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE email = $1`, [email]))[0].n).toBe(1);

    await page.getByRole("button", { name: `Remove ${email}` }).click();
    await confirm.getByRole("button", { name: `Remove ${email}` }).click();
    await expect.poll(async () => (await query<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE email = $1`, [email]))[0].n).toBe(0);
  });
});
