import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { waitForHydration } from "../support/hydrated";
import { openGroup } from "../support/record-editor-e2e";
import { entity, listValue, showTypeId } from "../support/show-builder";

// HSA-553: fixes from the curator's review of the show editor. A recording's Live Music Archive ID
// and etree ID are edited in its Details, and the show's end date in its own boxes; each saves.
// What the fields write is tested in recording-ids.test.ts and partial-date.test.ts. Invented data only.

test.beforeEach(async ({ context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
});

/** Save the draft: one change saves at once, more open the review first. */
async function saveAll(page: Page) {
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  const button = bar.getByRole("button", { name: /^(Save 1 change|Review and save)$/ });
  const review = (await button.textContent()) === "Review and save";
  await button.click();
  if (review) await page.getByRole("dialog").getByRole("button", { name: /^Save \d+ changes$/ }).click();
  await expect(bar).toContainText("No unsaved changes");
}

async function newShow(dateParts: [number, number, number]) {
  const showId = await entity("SHOW");
  await query(`INSERT INTO shows (id, "dateYear", "dateMonth", "dateDay", "showTypeId", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [showId, ...dateParts, await showTypeId()]);
  return showId;
}

test("a recording's Live Music Archive ID and etree ID are edited in its Details and saved", async ({ page }) => {
  const tag = randomBytes(4).toString("hex");
  const archive = await listValue("link_systems", "name", "Live Music Archive", { purpose: "LISTEN" });
  const etree = await listValue("link_systems", "name", "EtreeDB", { purpose: "IDENTIFY" });
  const showId = await newShow([2100 + randomBytes(2).readUInt16BE() % 7000, 5, 6]);
  const recordingId = await entity("RECORDING");
  await query(`INSERT INTO recordings (id, "showId", "updatedAt") VALUES ($1, $2, now())`, [recordingId, showId]);
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [recordingId, archive, `invented-item-${tag}`]);

  await page.goto(`/admin/shows/${showId}`);
  await openGroup(page, "Recordings");
  const recordings = page.getByRole("list", { name: "Recordings" });
  const details = recordings.getByRole("button", { name: /^Details of the / });
  await waitForHydration(details);
  await details.click();
  const lma = recordings.getByRole("textbox", { name: /^Live Music Archive ID of / });
  await expect(lma).toHaveValue(`invented-item-${tag}`);
  await lma.fill(`invented-item-${tag}-b`);
  await recordings.getByRole("textbox", { name: /^etree ID of / }).fill("12345");
  await saveAll(page);

  const rows = await query<{ linkSystemId: number; value: string }>(`SELECT "linkSystemId", value FROM external_ids WHERE "entityId" = $1 ORDER BY "linkSystemId", value`, [recordingId]);
  expect(rows).toEqual(
    [
      { linkSystemId: archive, value: `invented-item-${tag}-b` },
      { linkSystemId: etree, value: "12345" },
    ].sort((a, b) => a.linkSystemId - b.linkSystemId),
  );
});

test("the show's end date is typed as a year, month and day and saved to the date range", async ({ page }) => {
  // A year of this run's own: two shows on one date with no time would break save rule 5.
  const year = 2100 + randomBytes(2).readUInt16BE() % 7000;
  const showId = await newShow([year, 2, 4]);
  await page.goto(`/admin/shows/${showId}`);
  await openGroup(page, "When and where");
  const form = page.getByRole("region", { name: "When and where", exact: true });
  const day = form.getByRole("textbox", { name: "End day" });
  await waitForHydration(day);
  await form.getByRole("textbox", { name: "End year" }).fill(String(year));
  await form.getByRole("textbox", { name: "End month" }).fill("2");
  await day.fill("6");
  await expect(form.getByText(`On the page: February 4, ${year} to February 6, ${year}`)).toBeVisible();
  await saveAll(page);

  const [show] = await query<{ dateEndYear: number; dateEndMonth: number; dateEndDay: number }>(`SELECT "dateEndYear", "dateEndMonth", "dateEndDay" FROM shows WHERE id = $1`, [showId]);
  expect(show).toEqual({ dateEndYear: year, dateEndMonth: 2, dateEndDay: 6 });
  await page.reload();
  await openGroup(page, "When and where");
  await expect(page.getByRole("region", { name: "When and where", exact: true }).getByRole("textbox", { name: "End day" })).toHaveValue("06");
});
