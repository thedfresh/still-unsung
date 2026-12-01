import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../support/e2e";
import { seedSignedInUser } from "../support/auth-fixtures";
import { seedShowForReview } from "../support/show-review-seed";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test("an admin undoes a change from the Changes page, after a confirm step", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  const seeded = await seedShowForReview();
  const [first] = seeded.summaries;
  // A summary unique to this run, so retries and other runs do not match it.
  const edited = `A summary that the admin will undo (${Date.now()}-${Math.random().toString(36).slice(2, 8)}).`;

  await page.goto(`/admin/shows/${seeded.showId}`);
  const article = page.locator("main article").nth(0);
  await article.getByRole("button", { name: /^Edit summary of segment 1$/ }).click();
  await article.getByRole("textbox", { name: "Summary" }).fill(edited);
  await article.getByRole("button", { name: "Save" }).click();
  await expect(article.getByRole("textbox")).toHaveCount(0);
  await expect(article.getByText(edited, { exact: true })).toBeVisible();

  // The Changes page has an Undo button. It opens a confirm page that lists what will change.
  await page.goto("/admin/changes");
  const change = page.locator("details", { hasText: admin.email }).filter({ hasText: edited }).first();
  await change.locator("summary").click();
  await change.getByRole("link", { name: /^Undo/ }).click();
  await expect(page.getByRole("heading", { name: /^Undo change \d+$/ })).toBeVisible();
  // The readout lists the records twice by design: "Look at these first", then the groups. Read the groups list.
  const groupList = page.locator("main section").last();
  await expect(groupList.getByRole("heading", { level: 3 })).toBeVisible();
  await expect(groupList.getByText(`was: ${edited}`, { exact: true })).toHaveCount(1);
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  // Nothing is undone before the confirm.
  await page.goto(`/admin/shows/${seeded.showId}`);
  await expect(page.getByText(edited, { exact: true })).toBeVisible();

  await page.goBack();
  await page.getByRole("button", { name: "Confirm undo" }).click();
  await expect(page).toHaveURL(/\/admin\/changes$/);
  await expect(page.locator("details", { hasText: "Undone." }).filter({ hasText: edited }).first()).toBeVisible();

  // The segment has its old summary again, and the undo is a change that can be undone.
  await page.goto(`/admin/shows/${seeded.showId}`);
  await expect(page.getByText(first, { exact: true })).toBeVisible();
  await expect(page.getByText(edited, { exact: true })).toHaveCount(0);
  await page.goto("/admin/changes");
  const undo = page.locator("details", { hasText: "This change undid change" }).first();
  await undo.locator("summary").click();
  await expect(undo.getByRole("link", { name: /^Undo/ })).toBeVisible();
});
