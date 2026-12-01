import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { query } from "../support/auth-fixtures";
import { seedPublicShow } from "../support/public-show-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Add a spoken segment (invented text) to the first set of a show. */
async function addTalk(showId: number, key: string, summary: string | null, words: string | null, wordsPublic: boolean) {
  const [set] = await query<{ id: number }>(`SELECT id FROM sets WHERE "showId" = $1 ORDER BY position LIMIT 1`, [showId]);
  const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind, "isPublic") VALUES ('SEGMENT'::"EntityKind", true) RETURNING id`);
  await query(
    `INSERT INTO segments (id, "setId", "sortKey", delivery, summary, "wordsAsHeard", "wordsPublic", "updatedAt")
     VALUES ($1, $2, $3, 'SPOKEN'::"Delivery", $4, $5, $6, now())`,
    [entity.id, set.id, key, summary, words, wordsPublic],
  );
}

test("the Stage talk section shows the public words of a talk, with the summary above", async ({ page, request }) => {
  const fixture = await seedPublicShow();
  const tag = fixture.slug.split("-").pop();
  await addTalk(fixture.showId, "t1", `Summary one ${tag}`, `Words one ${tag}\nsecond line ${tag}`, true);
  await addTalk(fixture.showId, "t2", null, `Words two ${tag}`, true);
  await addTalk(fixture.showId, "t3", `Summary three ${tag}`, `HIDDEN-WORDS-THREE-${tag}`, false);
  await addTalk(fixture.showId, "t4", null, `HIDDEN-WORDS-FOUR-${tag}`, false);
  await addTalk(fixture.showId, "t5", null, null, false);

  await page.goto(`/shows/${fixture.slug}`);
  const section = page.getByRole("region", { name: "Stage talk" });
  await expect(section).toContainText(`Summary one ${tag}`);
  await expect(section).toContainText(`“Words one ${tag}`);
  await expect(section).toContainText(`second line ${tag}`);
  await expect(section).toContainText(`“Words two ${tag}”`);
  await expect(section).toContainText(`Summary three ${tag}`);
  // No empty placeholder, anywhere on the page.
  await expect(page.getByText("No summary yet")).toHaveCount(0);
  // The fixture has one talk first, so the second added talk is Talk 3. Its marker links to its entry.
  const marker = page.getByRole("link", { name: /^Talk 3\s*: stage talk/ });
  await expect(marker).toHaveAttribute("href", "#talk-3");
  await expect(section.locator("#talk-3")).toContainText(`Words two ${tag}`);

  const html = await (await request.get(`/shows/${fixture.slug}`)).text();
  expect(html).not.toContain("HIDDEN-WORDS");
  for (const secret of fixture.secret) expect(html, secret).not.toContain(secret);

  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(results.violations).toEqual([]);
});
