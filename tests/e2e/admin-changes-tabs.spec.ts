import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { callTool, makeAgentToken } from "../support/mcp-client";
import { expectCleanHere } from "../support/public-page";
import { addShow, freeDate } from "../support/show-builder";

// HSA-438: the Changes job has four tabs (Previews, Drafts, Rules, Log), each with its list beside
// the detail. The rail badge counts open previews and the admin's kept drafts. The rule check runs
// only on request. Undo in the log asks in the shared modal. Invented data only.

const TABS = ["Previews", "Drafts", "Rules", "Log"];

/** The number the rail badge shows, or 0 when it is hidden. */
async function badge(page: import("@playwright/test").Page): Promise<number> {
  const mark = page.getByTestId("changes-badge");
  return (await mark.count()) === 0
    ? 0
    : Number((await mark.locator("[aria-hidden]").textContent()) ?? 0);
}

/** Open previews in the whole database: other tests make them in parallel, so the badge is read against this. */
async function openPreviews(): Promise<number> {
  const [{ n }] = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM changesets WHERE status = 'PREVIEWED' AND "previewToken" IS NOT NULL AND "previewExpiresAt" > now()`,
  );
  return n;
}

/** The badge after a reload, less the open previews: what it counts of this admin's own drafts. */
async function draftsInBadge(
  page: import("@playwright/test").Page,
): Promise<number> {
  await page.reload();
  return (await badge(page)) - (await openPreviews());
}

test.describe("every tab of the Changes job", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([
      {
        name: "authjs.session-token",
        value: admin.sessionToken,
        url: baseURL!,
      },
    ]);
  });

  for (const [path, tab] of [
    ["/admin/changes/pending", "Previews"],
    ["/admin/changes/drafts", "Drafts"],
    ["/admin/rules", "Rules"],
    ["/admin/changes", "Log"],
  ]) {
    test(`${tab} shows the four tabs, marks itself and is clean`, async ({
      page,
    }) => {
      await page.goto(path);
      const tabs = page.getByRole("navigation", {
        name: "Changes",
        exact: true,
      });
      await expect(tabs.getByRole("link")).toHaveText(TABS);
      await expect(
        tabs.getByRole("link", { name: tab, exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        page
          .getByRole("navigation", { name: "Admin", exact: true })
          .getByRole("link", { name: /^Changes/ }),
      ).toHaveAttribute("aria-current", "page");
      await expectCleanHere(page, `${path} at the project size`);
    });
  }
});

test.describe("the Changes job beside its detail (HSA-438)", () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  let adminId: string;
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "The size is set by this test, not by the project.",
    );
    const admin = await seedSignedInUser("ADMIN");
    adminId = admin.id;
    await context.addCookies([
      {
        name: "authjs.session-token",
        value: admin.sessionToken,
        url: baseURL!,
      },
    ]);
  });

  test("counts a kept draft in the badge, opens it from the Drafts tab, and drops the count on a discard", async ({
    page,
  }) => {
    await page.goto("/admin/changes/drafts");
    const showId = await addShow({
      slug: `show-draft-${randomBytes(4).toString("hex")}`,
      ...(await freeDate()),
    });
    await query(
      `INSERT INTO drafts ("userId", kind, "recordKey", body, "updatedAt") VALUES ($1, 'show', $2, '{"v":1}'::jsonb, now())`,
      [adminId, String(showId)],
    );
    await expect.poll(() => draftsInBadge(page)).toBe(1);

    const list = page.getByRole("complementary", { name: "List" });
    // The row is named by the show's date, not its ID (HSA-438).
    const row = list
      .getByRole("listitem")
      .filter({ has: page.locator(`a[href="/admin/shows/${showId}"]`) });
    await expect(row.getByRole("link").first()).toHaveText(
      /^Show \d{4}-\d{2}-\d{2}/,
    );
    await expect(row.getByRole("link").first()).toHaveAttribute(
      "href",
      `/admin/shows/${showId}`,
    );
    await expectCleanHere(page, "/admin/changes/drafts with one draft");
    await row
      .getByRole("button", { name: /^Discard the draft of Show / })
      .click();
    await expect(list.getByText("You keep no drafts.")).toBeVisible();
    await expect.poll(() => draftsInBadge(page)).toBe(0);
    expect(
      await query(`SELECT 1 FROM drafts WHERE "userId" = $1`, [adminId]),
    ).toHaveLength(0);
  });

  test("lists an agent's open preview, counts it, and discards it", async ({
    page,
    request,
  }) => {
    const agent = await seedSignedInUser("AGENT");
    const token = await makeAgentToken(page, agent.email, "changes tabs e2e");
    const showId = await addShow({
      slug: `show-preview-${randomBytes(4).toString("hex")}`,
      ...(await freeDate()),
    });
    const rev = (
      await query<{ rev: number }>(`SELECT rev FROM shows WHERE id = $1`, [
        showId,
      ])
    )[0].rev;
    await page.goto("/admin/changes/pending");
    const made = await callTool(request, token, "preview_changes", {
      evidence: { ownKnowledge: true },
      edits: [
        {
          op: "update",
          type: "Show",
          id: showId,
          rev,
          fields: { eventName: "Invented Fest" },
        },
      ],
    });
    expect(made.isError, made.text).toBe(false);
    // This admin keeps no drafts, so the badge is the open previews, this one among them.
    await expect.poll(() => draftsInBadge(page)).toBe(0);
    expect(await badge(page)).toBeGreaterThan(0);

    // Other tests make previews too: open this agent's one, never the first in the list.
    const [{ id: previewId }] = await query<{ id: number }>(
      `SELECT id FROM changesets WHERE "userId" = $1 AND status = 'PREVIEWED'`,
      [agent.id],
    );
    const list = page.getByRole("complementary", { name: "List" });
    await list
      .locator(`li a[href="/admin/changes/pending/${previewId}"]`)
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/changes/pending/${previewId}$`),
    );
    await expect(page.getByRole("main")).toContainText("This preview is open.");
    await expectCleanHere(page, "an open preview");
    await page.getByRole("button", { name: "Discard this preview" }).click();
    await expect(page.getByRole("main")).toContainText(
      "This preview was discarded.",
    );
    await expect.poll(() => draftsInBadge(page)).toBe(0);
  });

  test("runs the rule check only when asked", async ({ page }) => {
    await page.goto("/admin/rules");
    const main = page.getByRole("main");
    await expect(
      main.getByRole("button", { name: "Check the rules now" }),
    ).toBeVisible();
    await expect(
      main.getByRole("region", { name: "Result of the check" }),
    ).toHaveCount(0);
    await page.reload();
    await expect(
      main.getByRole("region", { name: "Result of the check" }),
    ).toHaveCount(0);

    await main.getByRole("button", { name: "Check the rules now" }).click();
    const result = main.getByRole("region", { name: "Result of the check" });
    await expect(result).toBeVisible();
    await expect(result).toContainText("Rule 1.");
    await expectCleanHere(page, "/admin/rules after the check");
  });

  test("opens a change from the log, and Undo asks in the modal, then undoes it", async ({
    page,
    request,
  }) => {
    const agent = await seedSignedInUser("AGENT");
    const token = await makeAgentToken(page, agent.email, "changes log e2e");
    const showId = await addShow({
      slug: `show-log-${randomBytes(4).toString("hex")}`,
      ...(await freeDate()),
    });
    const rev = (
      await query<{ rev: number }>(`SELECT rev FROM shows WHERE id = $1`, [
        showId,
      ])
    )[0].rev;
    const name = `Invented Log Fest ${randomBytes(3).toString("hex")}`;
    const preview = await callTool(request, token, "preview_changes", {
      evidence: { ownKnowledge: true },
      edits: [
        {
          op: "update",
          type: "Show",
          id: showId,
          rev,
          fields: { eventName: name },
        },
      ],
    });
    expect(preview.isError, preview.text).toBe(false);
    const applied = await callTool(request, token, "apply_changes", {
      token: /Apply token: (suprev_\S+)/.exec(preview.text)![1],
    });
    expect(applied.isError, applied.text).toBe(false);
    const [{ id }] = await query<{ id: number }>(
      `SELECT "changesetId" AS id FROM changeset_items WHERE "tableName" = 'shows' AND "recordId" = $1 ORDER BY "changesetId" DESC LIMIT 1`,
      [showId],
    );

    // A link to one change finds its page; the list marks the open line.
    await page.goto(`/admin/changes?change=${id}`);
    const list = page.getByRole("complementary", { name: "List" });
    await expect(list.locator("li a[aria-current=page]")).toHaveCount(1);
    await expect(page.getByRole("main")).toContainText(
      "Evidence: own knowledge",
    );
    await expectCleanHere(page, "one change in the log");

    await page.getByRole("button", { name: `Undo change ${id}` }).click();
    const modal = page.getByRole("dialog");
    await expect(
      modal.getByRole("button", { name: `Confirm undo of change ${id}` }),
    ).toBeVisible();
    await expectCleanHere(page, "the undo modal");
    await modal.getByRole("button", { name: "Cancel" }).click();
    await expect(modal).toBeHidden();
    expect(
      (
        await query<{ e: string | null }>(
          `SELECT "eventName" AS e FROM shows WHERE id = $1`,
          [showId],
        )
      )[0].e,
    ).toBe(name);

    await page.getByRole("button", { name: `Undo change ${id}` }).click();
    await page
      .getByRole("button", { name: `Confirm undo of change ${id}` })
      .click();
    await expect
      .poll(
        async () =>
          (
            await query<{ e: string | null }>(
              `SELECT "eventName" AS e FROM shows WHERE id = $1`,
              [showId],
            )
          )[0].e,
      )
      .toBeNull();
    await expect(page).toHaveURL(
      /\/admin\/changes\?page=\d+&change=\d+$|\/admin\/changes\?change=\d+$/,
    );
  });
});
