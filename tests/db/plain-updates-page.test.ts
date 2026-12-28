// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UpdateKind } from "@/generated/prisma/enums";
import { readRecentUpdates } from "@/lib/data/public/recent-updates";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { DEFAULT_VIEW, type UpdatesView } from "@/lib/updates/updates-view";
import { headFacts, pageDocument } from "../support/page-html";
import { expectSameHead, expectSameMain, islandScripts } from "../support/plain-record-pages";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity, row, songWorkKind } from "../support/show-builder";

// Recent updates (HSA-655) on invented data: the reader of the stored rows, then the page on the
// plain public server and on Next.js (the same HTML inside <main> and the same head), with no
// script. Next.js is the production build (`npm run build` first). The rows are written here
// directly: how a save stores them is `tests/db/recent-updates.test.ts`.

const db = getPrisma();
let servers: PlainServers;
const DAY = 24 * 60 * 60 * 1000;
const ids = { early: 0, late: 0, hidden: 0, laterSecret: 0, tune: 0 };

/** A stored row of one change, `daysAgo` days ago. */
async function stored(kind: UpdateKind, daysAgo: number, at: { show?: number | null; first?: number | null; line?: string; named?: number[] } = {}) {
  const user = await db.user.findFirstOrThrow({ select: { id: true } });
  const changedAt = new Date(Date.now() - daysAgo * DAY);
  const changeset = await db.changeset.create({ data: { userId: user.id, path: "ADMIN", status: "APPLIED", ownKnowledge: true, summary: "Invented change", appliedAt: changedAt } });
  const show = at.show === undefined ? null : at.show;
  await db.recentUpdate.create({
    data: { changesetId: changeset.id, kind, changedAt, firstShowId: at.first === undefined ? show : at.first, showId: show, line: at.line ?? null, namedIds: at.named ?? [] },
  });
}

beforeAll(async () => {
  await resetDatabase(db);
  await addUser({ email: "admin@example.test", role: "ADMIN" });
  const kind = await songWorkKind();
  ids.tune = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [ids.tune, "Invented Tune", "invented-tune", kind]);
  ids.laterSecret = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [ids.laterSecret, "Later Secret Tune", "later-secret-tune", kind]);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  // Two shows on one day, told apart by their time labels.
  ids.early = await addShow({ slug: "1979-05-06-early", year: 1979, month: 5, day: 6, orderOnDate: 1, timeLabel: "Early", bandId });
  ids.late = await addShow({ slug: "1979-05-06-late", year: 1979, month: 5, day: 6, orderOnDate: 2, timeLabel: "Late", bandId });
  ids.hidden = await addShow({ slug: "1979-05-09-hidden", year: 1979, month: 5, day: 9, bandId, isPublic: false });
  const hiddenRecording = await entity("RECORDING", false);
  await row("recordings", ["id", "showId"], [hiddenRecording, ids.early]);

  // The last 7 days.
  await stored("NEW_DATE", 1, { show: ids.early });
  await stored("SETLIST_CORRECTION", 2, { show: ids.early, line: "Added “Invented Tune” to First set", named: [ids.tune] });
  await stored("SETLIST_CORRECTION", 3, { show: ids.early, line: "Corrected “Invented Tune”", named: [ids.tune] });
  await stored("DATE_VENUE_CORRECTION", 3, { show: ids.late, line: "Date moved from May 5, 1979 to May 6, 1979" });
  await stored("START_TIME", 1, { show: ids.early });
  await stored("START_TIME", 2, { show: ids.late });
  await stored("SONG_CREDITS", 1, { named: [ids.tune] });
  // Left out: a private show, a private recording, a song made private after the change, a deleted
  // show, and a named record that no longer exists with no delete item.
  await stored("NEW_DATE", 1, { show: ids.hidden });
  await stored("START_TIME", 1, { show: ids.hidden });
  await stored("RECORDING_ADDED", 1, { show: ids.early, line: "Secret recording line", named: [hiddenRecording] });
  await stored("SETLIST_CORRECTION", 2, { show: ids.late, line: "Removed “Later Secret Tune”", named: [ids.laterSecret] });
  await stored("NEW_DATE", 2, { show: null, first: 99_999_999 });
  await stored("SETLIST_CORRECTION", 2, { show: ids.late, line: "Gone tune line", named: [99_999_998] });
  await db.entity.update({ where: { id: ids.laterSecret }, data: { isPublic: false } });
  // Older: in the 30-day view, then in the 90-day view only.
  await stored("SHOW_NOTES", 20, { show: ids.late });
  await stored("NEW_SETLIST", 40, { show: ids.late });
  await stored("NEW_DATE", 120, { show: ids.late });
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

const view = (more: Partial<UpdatesView>): UpdatesView => ({ ...DEFAULT_VIEW, ...more });
const summary = async (one: UpdatesView) =>
  (await readRecentUpdates(one, db)).groups.map((group) => ({ kind: group.kind, count: group.count, shows: group.shows.map((show) => [show.row.href, ...show.lines]) }));

describe("the reader of the stored rows", () => {
  it("gives the types in the page's order, each show once with its lines newest first, and counts for the counted types", async () => {
    expect(await summary(DEFAULT_VIEW)).toEqual([
      { kind: "NEW_DATE", count: 1, shows: [["/shows/1979-05-06-early"]] },
      { kind: "SETLIST_CORRECTION", count: 1, shows: [["/shows/1979-05-06-early", "Added “Invented Tune” to First set", "Corrected “Invented Tune”"]] },
      { kind: "DATE_VENUE_CORRECTION", count: 1, shows: [["/shows/1979-05-06-late", "Date moved from May 5, 1979 to May 6, 1979"]] },
      { kind: "START_TIME", count: 2, shows: [] },
      { kind: "SONG_CREDITS", count: 1, shows: [] },
    ]);
  });

  it("leaves out a private show, a private record, a record made private after the change, a deleted show and a lost record", async () => {
    const text = JSON.stringify(await readRecentUpdates(view({ days: 90 }), db));
    for (const word of ["hidden", "Secret", "Gone tune"]) expect(text).not.toContain(word);
    expect(text).not.toContain(`"id":${ids.hidden}`);
  });

  it("widens with the date range and narrows to one type", async () => {
    expect((await summary(view({ days: 30 }))).map((group) => group.kind)).toContain("SHOW_NOTES");
    expect((await summary(view({ days: 30 }))).map((group) => group.kind)).not.toContain("NEW_SETLIST");
    const wide = await summary(view({ days: 90 }));
    expect(wide.map((group) => group.kind)).toContain("NEW_SETLIST");
    // The change 120 days ago is in no range.
    expect(wide.find((group) => group.kind === "NEW_DATE")?.shows).toEqual([["/shows/1979-05-06-early"]]);
    expect(await summary(view({ kind: "SETLIST_CORRECTION" }))).toEqual([
      { kind: "SETLIST_CORRECTION", count: 1, shows: [["/shows/1979-05-06-early", "Added “Invented Tune” to First set", "Corrected “Invented Tune”"]] },
    ]);
    expect(await summary(view({ kind: "SOURCES", days: 90 }))).toEqual([]);
  });
});

const PATHS = ["/updates", "/updates?type=setlist-corrections&days=30", "/updates?type=sources"];
const plainPage = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path));

describe("the plain server draws Recent updates as Next.js does", () => {
  it("the same HTML inside <main> and the same head, for each view", async () => {
    await expectSameMain(servers, PATHS);
    await expectSameHead(servers, PATHS);
  }, 120_000);

  it("indexes the view it opens on, and not a filtered view, each with its own canonical address", async () => {
    const head = async (path: string) => headFacts(await plainPage(path)).lines;
    const robots = (lines: string[]) => lines.find((line) => line.startsWith("robots=")) ?? "";
    expect(headFacts(await plainPage("/updates")).title).toBe("Recent updates – StillUnsung");
    const main = await head("/updates");
    expect(main).toContain(`canonical=${servers.next.origin}/updates`);
    expect(main.some((line) => line.startsWith("description=What changed"))).toBe(true);
    expect(robots(main)).not.toContain("noindex");
    // The keys of the default view are left out of the canonical address.
    const filtered = await head("/updates?days=30&type=setlist-corrections");
    expect(filtered).toContain(`canonical=${servers.next.origin}/updates?type=setlist-corrections&days=30`);
    expect(robots(filtered)).toContain("noindex");
    expect(await head("/updates?days=7&type=everything")).toContain(`canonical=${servers.next.origin}/updates`);
  }, 60_000);
});

describe("Recent updates with no JavaScript", () => {
  it("draws the title, both filters as links that keep the other filter, and the chosen ones marked", async () => {
    const page = await plainPage("/updates?days=30");
    expect(islandScripts(page).filter((one) => !one.includes("search-box"))).toEqual([]);
    const main = page.querySelector("main")!;
    expect(main.querySelector("h1")?.textContent).toBe("Recent updates");
    const filters = main.querySelector('nav[aria-label="Filters"]')!;
    const links = [...filters.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")]);
    expect(links).toContainEqual(["Everything", "/updates?days=30", "page"]);
    expect(links).toContainEqual(["Setlist corrections", "/updates?type=setlist-corrections&days=30", null]);
    expect(links).toContainEqual(["Last 7 days", "/updates", null]);
    expect(links).toContainEqual(["Last 30 days", "/updates?days=30", "page"]);
    expect(links).toContainEqual(["Last 90 days", "/updates?days=90", null]);
    expect(links).toHaveLength(14);
  }, 60_000);

  it("lists each show with its date, time label, place and line, linked to its page; and the counts", async () => {
    const main = (await plainPage("/updates")).querySelector("main")!;
    const headings = [...main.querySelectorAll("h2")].map((h) => h.textContent);
    expect(headings).toEqual(["New dates1 show", "Setlist corrections1 show", "Date and venue corrections1 show", "Other changes"]);
    const text = main.textContent ?? "";
    expect(text).toContain("Added “Invented Tune” to First set");
    expect(text).toContain("Start times2 changes");
    expect(text).toContain("Song credits1 change");
    // The two shows of one day are told apart by their time labels.
    expect(text).toContain("1979-05-06 (Early)");
    expect(text).toContain("1979-05-06 (Late)");
    const hrefs = [...main.querySelectorAll("li a[href^='/shows/']")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/shows/1979-05-06-early", "/shows/1979-05-06-late"]));
    for (const word of ["hidden", "Secret", "Gone tune"]) expect(main.innerHTML).not.toContain(word);
  }, 60_000);

  it("says so for a period with no changes", async () => {
    const main = (await plainPage("/updates?type=sources")).querySelector("main")!;
    expect(main.textContent).toContain("No source changes in the last 7 days.");
    expect(main.querySelectorAll("li.show-row")).toHaveLength(0);
  }, 60_000);
});
