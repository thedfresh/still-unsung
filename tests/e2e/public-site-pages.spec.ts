import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { checkPage, expectCleanHere } from "../support/public-page";
import { entity, row } from "../support/show-builder";

const PAGES = ["/", "/about", "/contact", "/credits", "/shows-that-werent", "/explore", "/gone", "/no-such-page"];

test.describe("guide pages", () => {
  test("a guide page shows its record's title and its text through the text module", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const guideId = await entity("GUIDE_PAGE");
    const body = `How to read a setlist ${tag}.\n\nSee [[guide:missing-${tag}|a page that does not exist]].`;
    await row("guide_pages", ["id", "title", "body", "slug"], [guideId, `Reading the archive ${tag}`, body, `reading-${tag}`]);
    await page.goto(`/guides/reading-${tag}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Reading the archive ${tag}`);
    await expect(page.getByText(`How to read a setlist ${tag}.`)).toBeVisible();
    // The wikilink to a missing page is plain words, never a link.
    await expect(page.getByText("a page that does not exist")).toBeVisible();
    await expect(page.getByRole("link", { name: "a page that does not exist" })).toHaveCount(0);
    await expectCleanHere(page);
  });
});

test.describe("site pages", () => {
  for (const path of PAGES) {
    test(`${path} has one h1, no violations and no sideways scroll`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await checkPage(page, path);
    });
  }
});
