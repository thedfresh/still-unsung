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
async function propose(request: APIRequestContext, token: string, s: Seeded): Promise<void> {
  const made = await callTool(request, token, "preview_changes", {
    evidence: { ownKnowledge: true },
    edits: [
      { op: "update", type: "Show", id: s.showId, rev: await revOf("shows", s.showId), fields: { eventName: `Invented Fest ${s.tag}` } },
      { op: "create", type: "Segment", fields: { setId: s.setId, sortKey: "am", workId: s.added } },
      { op: "delete", type: "Segment", id: s.second, rev: await revOf("segments", s.second) },
    ],
  });
  expect(made.isError, made.text).toBe(false);
}

async function openProposal(page: Page, showId: number) {
  await page.goto(`/admin/shows/${showId}`);
  await page.getByRole("button", { name: "An agent proposes 3 changes · View" }).click();
  return page.getByRole("region", { name: "The agent's proposal" });
}

test.describe("an agent's proposal in the show editor (HSA-232)", () => {
  let token: string;
  test.beforeEach(async ({ context, baseURL, page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The admin editors run at desktop width.");
    const admin = await seedSignedInUser("ADMIN");
    const agent = await seedSignedInUser("AGENT");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    token = await makeAgentToken(page, agent.email, "proposal e2e");
  });

  test("shows the notice, the drawer and the marks; Apply waits for an unsaved draft, then applies the whole proposal", async ({ page, request }) => {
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
    await expect(drawer).toContainText("Save or discard your draft first.");
    await eventName.fill("");
    await expect(drawer.getByRole("button", { name: "Apply this proposal" })).toBeEnabled();

    // Folding the list of changes keeps the drawer short, so the marked rows under it show.
    await drawer.getByText("The changes, by record").click();
    await expect(page.getByRole("article", { name: `segment 1 Lark ${s.tag}` })).toBeInViewport();

    await drawer.getByRole("button", { name: "Apply this proposal" }).click();
    await expect(page.getByRole("button", { name: /An agent proposes/ })).toBeHidden();
    await expect(page.getByLabel("Event", { exact: true })).toHaveValue(`Invented Fest ${s.tag}`);
    await expect(page.getByRole("article", { name: `segment 2 Swift ${s.tag}` })).toBeVisible();
    const stored = await query<{ title: string }>(`SELECT w.title FROM segments g JOIN works w ON w.id = g."workId" WHERE g."setId" = $1 ORDER BY g."sortKey"`, [s.setId]);
    expect(stored.map((r) => r.title)).toEqual([`Lark ${s.tag}`, `Swift ${s.tag}`]);
  });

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
