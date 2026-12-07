import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { checkPage, expectCleanHere } from "../support/public-page";
import { chooseFromMenu, countRecord, signInAdminAtDesktop } from "../support/record-editor-e2e";
import { addNote, addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-403: "Merge into another …" in a record editor. Pick the record to keep with the shared
// picker, read what moves, merge in one save, land on the kept record with a line and its Undo;
// the old address sends readers on with one redirect. A song and a place. Invented data only.

interface Pair {
  loser: number;
  keeper: number;
  loserName: string;
  keeperName: string;
  loserPath: string;
  keeperPath: string;
  moves: string;
}

/** Two songs: the one that goes is played in a show and has a note. */
async function songs(tag: string): Promise<Pair> {
  const kind = await songWorkKind();
  const loser = await entity("WORK");
  await row("works", ["id", "title", "workKindId", "slug"], [loser, `Wren ${tag}`, kind, `wren-${tag}`]);
  const keeper = await entity("WORK");
  await row("works", ["id", "title", "workKindId", "slug"], [keeper, `Kestrel ${tag}`, kind, `kestrel-${tag}`]);
  const showId = await addShow({ slug: `record-merge-${tag}`, ...(await freeDate()) });
  await addSegment(await addSet(showId, await testSetType(tag)), "a", { workId: loser });
  await addNote(`A remark ${tag}`, false, loser);
  return { loser, keeper, loserName: `Wren ${tag}`, keeperName: `Kestrel ${tag}`, loserPath: `/songs/wren-${tag}`, keeperPath: `/songs/kestrel-${tag}`, moves: "1 row, 1 note" };
}

/** Two places: the one that goes has a show and a note. */
async function places(tag: string): Promise<Pair> {
  const make = async (name: string, slug: string) => {
    const id = await entity("PLACE");
    await row("places", ["id", "slug"], [id, slug]);
    await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, name, 1]);
    return id;
  };
  const loser = await make(`Invented Hall ${tag}`, `invented-hall-${tag}`);
  const keeper = await make(`Invented Arena ${tag}`, `invented-arena-${tag}`);
  await addShow({ slug: `record-merge-${tag}`, ...(await freeDate()), placeId: loser });
  await addNote(`A remark ${tag}`, false, loser);
  return { loser, keeper, loserName: `Invented Hall ${tag}`, keeperName: `Invented Arena ${tag}`, loserPath: `/places/invented-hall-${tag}`, keeperPath: `/places/invented-arena-${tag}`, moves: "1 show, 1 name, 1 note" };
}

const KINDS = [
  { path: "works", table: "works", noun: "work", seed: songs },
  { path: "places", table: "places", noun: "place", seed: places },
];

const count = countRecord;

test.describe("merging a record from its editor (HSA-403)", () => {
  signInAdminAtDesktop();

  for (const kind of KINDS) {
    test(`${kind.noun}: pick the one to keep, read what moves, merge in one save, the old address redirects, and Undo puts both back`, async ({ page, request }) => {
      const pair = await kind.seed(randomBytes(4).toString("hex"));
      await page.goto(`/admin/${kind.path}/${pair.loser}`);
      // A work opens it from the record frame's ⋯ menu (HSA-437); a place has its own button.
      if (kind.path === "works") await chooseFromMenu(page, kind.noun, `Merge into another ${kind.noun}…`);
      else await page.getByRole("button", { name: `Merge into another ${kind.noun}…` }).click();
      const review = page.getByRole("dialog", { name: `Merge this ${kind.noun} into another` });
      await expect(review).toContainText(`Find the ${kind.noun} to keep.`);
      // Nothing is picked yet, so nothing can be merged.
      await expect(review.getByRole("button", { name: `Merge into another ${kind.noun}` })).toBeDisabled();

      await review.getByRole("button", { name: `Find ${kind.noun}` }).click();
      await review.getByRole("combobox", { name: `Search ${kind.noun} by name` }).fill(pair.keeperName);
      await review.getByRole("option", { name: new RegExp(`^${pair.keeperName}`) }).click();
      await expect(review).toContainText(`The ${kind.noun} "${pair.loserName}" goes. Everything on it moves to the ${kind.noun} "${pair.keeperName}".`);
      await expect(review).toContainText(`These move, in the same save: ${pair.moves}.`);
      await expect(review).toContainText(`${pair.loserPath} sends readers to ${pair.keeperPath}.`);
      if (kind.noun === "work") await expect(review).toContainText(`These become other names of the work "${pair.keeperName}", so search still finds it: "${pair.loserName}".`);
      await expectCleanHere(page, `the ${kind.noun} editor with the merge review open`);

      await review.getByRole("button", { name: `Merge into the ${kind.noun} "${pair.keeperName}"` }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/${kind.path}/${pair.keeper}\\?merged=\\d+$`));
      await expect(page.getByRole("status").filter({ hasText: "Merged" })).toContainText(`Merged the ${kind.noun} "${pair.loserName}" into this ${kind.noun}.`);
      expect(await count(kind.table, pair.loser)).toBe(0);
      const moved = await request.get(pair.loserPath, { maxRedirects: 0 });
      expect(moved.status()).toBe(301);
      expect(moved.headers().location).toMatch(new RegExp(`${pair.keeperPath}$`));
      await checkPage(page, new URL(page.url()).pathname + new URL(page.url()).search);

      await page.getByRole("link", { name: `Undo the merge of the ${kind.noun} "${pair.loserName}"` }).click();
      await expect(page).toHaveURL(/\/admin\/changes\/\d+\/undo$/);
      await page.getByRole("button", { name: "Confirm undo" }).click();
      await expect.poll(() => count(kind.table, pair.loser)).toBe(1);
    });
  }

  test("a record cannot be merged into itself: the review says so, and Keep both closes it", async ({ page }) => {
    const pair = await songs(randomBytes(4).toString("hex"));
    await page.goto(`/admin/works/${pair.loser}`);
    await chooseFromMenu(page, "work", "Merge into another work…");
    const review = page.getByRole("dialog", { name: "Merge this work into another" });
    await review.getByRole("button", { name: "Find work" }).click();
    await review.getByRole("combobox", { name: "Search work by name" }).fill(pair.loserName);
    await review.getByRole("option", { name: new RegExp(`^${pair.loserName}`) }).click();
    await expect(review.getByRole("alert")).toContainText("A record cannot be merged into itself.");
    await expect(review.getByRole("button", { name: `Merge into the work "${pair.loserName}"` })).toBeDisabled();
    await review.getByRole("button", { name: "Keep both" }).click();
    await expect(review).toBeHidden();
    expect(await count("works", pair.loser)).toBe(1);
  });
});
