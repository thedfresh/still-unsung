import { randomBytes } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test, type Page } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { callTool, makeAgentToken } from "../support/mcp-client";
import { expectCleanHere } from "../support/public-page";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// HSA-232: an agent's proposal in the show editor. The agent makes it through the MCP preview
// tool; the editor shows a notice in the top bar, the proposal's cards in a drawer and its marks
// in place. Apply and Discard take the whole proposal; Apply waits while the draft has unsaved
// changes. Invented data only.

/** A show with one set of two songs, and a third song the agent will add. */
async function seed() {
  const tag = randomBytes(4).toString("hex");
  const showId = await addShow({ slug: `show-proposal-${tag}`, ...(await freeDate()) });
  const setId = await addSet(showId, await testSetType(tag));
  const kind = await songWorkKind();
  const work = async (title: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [id, `${title} ${tag}`, kind]);
    return id;
  };
  const first = await addSegment(setId, "a", { workId: await work("Lark") });
  const second = await addSegment(setId, "b", { workId: await work("Plover") });
  return { tag, showId, setId, first, second, added: await work("Swift") };
}

type Seeded = Awaited<ReturnType<typeof seed>>;

const revOf = async (table: "shows" | "segments", id: number) => (await query<{ rev: number }>(`SELECT rev FROM ${table} WHERE id = $1`, [id]))[0].rev;

/** The agent proposes three changes through the MCP tool: an event name, a new row after the first, and the second row's delete. */
async function propose(request: APIRequestContext, token: string, s: Seeded, evidence: Record<string, unknown> = { ownKnowledge: true }): Promise<void> {
  const made = await callTool(request, token, "preview_changes", {
    evidence,
    edits: [
      { op: "update", type: "Show", id: s.showId, rev: await revOf("shows", s.showId), fields: { eventName: `Invented Fest ${s.tag}` } },
      { op: "create", type: "Segment", fields: { setId: s.setId, sortKey: "am", workId: s.added } },
      { op: "delete", type: "Segment", id: s.second, rev: await revOf("segments", s.second) },
    ],
  });
  expect(made.isError, made.text).toBe(false);
}

/** The stored songs of the set, in order. */
const savedTitles = async (setId: number) =>
  (await query<{ title: string }>(`SELECT w.title FROM segments g JOIN works w ON w.id = g."workId" WHERE g."setId" = $1 ORDER BY g."sortKey"`, [setId])).map((r) => r.title);

/** Save every change of the open review; wait until the review closes. */
async function saveReviewed(page: Page) {
  await page.getByRole("button", { name: /^Save \d+ changes$/ }).click();
  await expect(page.getByRole("button", { name: /^Save \d+ changes$/ })).toBeHidden();
}

async function openProposal(page: Page, showId: number) {
  await page.goto(`/admin/shows/${showId}`);
  await page.getByRole("button", { name: "An agent proposes 3 changes · View" }).click();
  return page.getByRole("region", { name: "The agent's proposal" });
}

test.describe("an agent's proposal in the show editor (HSA-232)", () => {
  let token: string;
  test.beforeEach(async ({ context, baseURL, page }) => {
    const admin = await seedSignedInUser("ADMIN");
    const agent = await seedSignedInUser("AGENT");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    token = await makeAgentToken(page, agent.email, "proposal e2e");
  });

  test("shows the notice, the drawer and the marks; Apply waits for an unsaved draft, then applies the whole proposal", async ({ page, request }, testInfo) => {
    // Open question (HSA-448): below 900 px the page is one column and nothing scrolls to the marked
    // row, so "folding the drawer shows the rows under it" does not hold at tablet as written.
    test.skip(testInfo.project.name !== "desktop", "Where the drawer sits at tablet width is not decided yet (HSA-448).");
    const s = await seed();
    await propose(request, token, s);
    const drawer = await openProposal(page, s.showId);
    await expect(drawer).toContainText(`Invented Fest ${s.tag}`);
    await expect(drawer).toContainText("Evidence: own knowledge");

    // The marks in place: the show's facts changed, the second row removed, the new row between the two.
    await expect(page.locator("section[aria-labelledby=show-fields]")).toContainText("Proposed: Changed");
    await expect(page.getByRole("article", { name: `segment 2 Plover ${s.tag}` })).toContainText("Proposed: Removed");
    const rows = page.locator("[data-column=setlist] li");
    await expect(rows.filter({ hasText: `Swift ${s.tag}` })).toContainText("Proposed: New");
    await expectCleanHere(page, "the show editor with an agent's proposal open");

    // With an unsaved draft, Apply waits and says why. The draft is never touched.
    const eventName = page.getByLabel("Event", { exact: true });
    await eventName.fill("My own name");
    await expect(drawer.getByRole("button", { name: "Apply this proposal" })).toBeDisabled();
    await expect(drawer).toContainText("Save or discard your draft first, or copy the proposal into it.");
    await eventName.fill("");
    await expect(drawer.getByRole("button", { name: "Apply this proposal" })).toBeEnabled();

    // Folding the list of changes keeps the drawer short, so the marked rows under it show.
    await drawer.getByText("The changes, by record").click();
    await expect(page.getByRole("article", { name: `segment 1 Lark ${s.tag}` })).toBeInViewport();

    await drawer.getByRole("button", { name: "Apply this proposal" }).click();
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();
    await expect(page.getByLabel("Event", { exact: true })).toHaveValue(`Invented Fest ${s.tag}`);
    await expect(page.getByRole("article", { name: `segment 2 Swift ${s.tag}` })).toBeVisible();
    expect(await savedTitles(s.setId)).toEqual([`Lark ${s.tag}`, `Swift ${s.tag}`]);
  });

  // HSA-395: "Copy into my draft" makes the proposal the admin's own draft edits, then discards it.
  test("Copy into an empty draft: the proposal's changes are the draft's, and one save writes them", async ({ page, request }) => {
    const s = await seed();
    await propose(request, token, s);
    const drawer = await openProposal(page, s.showId);
    await drawer.getByRole("button", { name: "Copy into my draft" }).click();
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();
    await expect(page.getByLabel("Event", { exact: true })).toHaveValue(`Invented Fest ${s.tag}`);
    await expect(page.getByRole("article", { name: `segment 2 Swift ${s.tag}` })).toBeVisible();
    await expect(page.locator("[data-column=setlist]")).toContainText(`Plover ${s.tag}`);
    // The proposal is discarded; nothing is saved yet.
    expect(await savedTitles(s.setId)).toEqual([`Lark ${s.tag}`, `Plover ${s.tag}`]);
    await expectCleanHere(page, "the show editor with a copied proposal");

    await page.getByRole("button", { name: "Review and save" }).click();
    await saveReviewed(page);
    await expect.poll(() => savedTitles(s.setId)).toEqual([`Lark ${s.tag}`, `Swift ${s.tag}`]);
    expect((await query<{ eventName: string | null }>(`SELECT "eventName" FROM shows WHERE id = $1`, [s.showId]))[0].eventName).toBe(`Invented Fest ${s.tag}`);
  });

  // HSA-395: the copy is kept on the server with the discard, so closing the tab right after it loses nothing.
  test("Copy is kept on the server: a reload right after it still has the copied draft and no proposal", async ({ page, request }) => {
    const s = await seed();
    await propose(request, token, s);
    const drawer = await openProposal(page, s.showId);
    await drawer.getByRole("button", { name: "Copy into my draft" }).click();
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();
    // No wait for the editor's own delayed keep: the copy was kept by the copy itself.
    await page.reload();
    await expect(page.getByLabel("Event", { exact: true })).toHaveValue(`Invented Fest ${s.tag}`);
    await expect(page.getByRole("article", { name: `segment 2 Swift ${s.tag}` })).toBeVisible();
    await expect(page.locator("[data-column=setlist]")).toContainText(`Plover ${s.tag}`);
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();
    expect(await savedTitles(s.setId)).toEqual([`Lark ${s.tag}`, `Plover ${s.tag}`]);

    await page.getByRole("button", { name: "Review and save" }).click();
    await saveReviewed(page);
    await expect.poll(() => savedTitles(s.setId)).toEqual([`Lark ${s.tag}`, `Swift ${s.tag}`]);
  });

  test("Copy into a draft with other evidence shows the evidence as a conflict to settle", async ({ page, request }) => {
    const s = await seed();
    const sourceId = await entity("SOURCE");
    await row("sources", ["id", "key", "title"], [sourceId, `key-${s.tag}`, `Invented notebook ${s.tag}`]);
    await propose(request, token, s, { sourceId, place: "p. 7" });
    const drawer = await openProposal(page, s.showId);
    await page.getByLabel("Event", { exact: true }).fill("My own name");
    await drawer.getByRole("button", { name: "Copy into my draft" }).click();
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();

    // The draft keeps its own evidence until the curator settles it; Save waits.
    const evidence = page.getByRole("group", { name: "Conflict: Evidence" });
    await expect(evidence).toContainText("my own knowledge");
    await expect(evidence).toContainText(`source ${sourceId} (p. 7)`);
    await expect(page.getByText("Settle each conflict first")).toBeVisible();
    await evidence.getByRole("button", { name: "Take the agent's" }).click();
    await expect(evidence).toBeHidden();
    await page.getByRole("group", { name: /^Conflict: / }).getByRole("button", { name: "Take the agent's" }).click();
    await saveReviewed(page);
    await expect.poll(async () => (await query<{ sourceId: number | null }>(`SELECT "sourceId" FROM changesets WHERE status = 'APPLIED' ORDER BY id DESC LIMIT 1`))[0]?.sourceId).toBe(sourceId);
  });

  for (const side of ["Keep mine", "Take the agent's"] as const) {
    test(`Copy into an open draft shows the conflict; "${side}" settles it`, async ({ page, request }) => {
      const s = await seed();
      await propose(request, token, s);
      const drawer = await openProposal(page, s.showId);
      await page.getByLabel("Event", { exact: true }).fill("My own name");
      await expect(drawer.getByRole("button", { name: "Apply this proposal" })).toBeDisabled();
      await drawer.getByRole("button", { name: "Copy into my draft" }).click();
      await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();

      // The draft keeps its own value until the conflict is settled; Save waits.
      const conflict = page.getByRole("group", { name: /^Conflict: / });
      await expect(conflict).toContainText("My own name");
      await expect(conflict).toContainText(`Invented Fest ${s.tag}`);
      await expect(page.getByLabel("Event", { exact: true })).toHaveValue("My own name");
      await expect(page.getByText("Settle each conflict first")).toBeVisible();
      await conflict.getByRole("button", { name: side }).click();
      await expect(conflict).toBeHidden();
      const kept = side === "Keep mine" ? "My own name" : `Invented Fest ${s.tag}`;
      await expect(page.getByLabel("Event", { exact: true })).toHaveValue(kept);

      await saveReviewed(page);
      await expect.poll(async () => (await query<{ eventName: string | null }>(`SELECT "eventName" FROM shows WHERE id = $1`, [s.showId]))[0].eventName).toBe(kept);
      expect(await savedTitles(s.setId)).toEqual([`Lark ${s.tag}`, `Swift ${s.tag}`]);
    });
  }

  test("Discard drops the whole proposal and saves nothing", async ({ page, request }) => {
    const s = await seed();
    await propose(request, token, s);
    const drawer = await openProposal(page, s.showId);
    await drawer.getByRole("button", { name: "Discard this proposal" }).click();
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();
    expect((await query<{ n: number }>(`SELECT count(*)::int AS n FROM segments WHERE "setId" = $1`, [s.setId]))[0].n).toBe(2);
    expect((await query<{ eventName: string | null }>(`SELECT "eventName" FROM shows WHERE id = $1`, [s.showId]))[0].eventName).toBeNull();
  });
});
