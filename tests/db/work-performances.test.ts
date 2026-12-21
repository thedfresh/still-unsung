import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { workPageSummaries } from "@/lib/data/counting";
import { versionLyrics } from "@/lib/data/picker";
import { getShowEditData } from "@/lib/data/shows/edit";
import { workPerformances } from "@/lib/data/shows/work-performances";
import { getWorkEditData } from "@/lib/data/works/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { movedInShowDraft } from "@/lib/drafts/joined";
import { AppError } from "@/lib/errors";
import { countedChanges } from "@/lib/order/row-changes";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { placeSwitches, setPlaceState } from "@/lib/shows/draft-words-switch";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity } from "../support/show-builder";
import { wordsVersionWork } from "../support/words-version-work";

// HSA-535: a song's "Every performance" list: one row per segment of the work, oldest show first,
// with a square per place of its words version; the header's count; and a change made from the
// song's panel, saved to the show through the shared save. Invented data only.

const db = getPrisma();
let admin: CurrentUser;
const counter = queryCounter();

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

/** A work whose standard version sings verse 1, the chorus and verse 2. */
const lyricWork = () => wordsVersionWork(db, "Invented Strip Song");

/** A show on its own date with one set; the segments go into the set in order. */
async function showWith(year: number, day: number, songs: Array<{ workId: number | null; joins?: boolean; extent?: string }>, extra: { isPublic?: boolean; timeLabel?: string } = {}) {
  const time = extra.timeLabel === "Late" ? "22:00" : extra.timeLabel === "Early" ? "20:00" : null;
  const slug = `invented-strip-${year}-${day}-${extra.timeLabel ?? "x"}`.toLowerCase();
  const showId = await addShow({ slug, year, month: 3, day, timeLabel: extra.timeLabel ?? null, scheduledTime: time, scheduledTimeCertainty: time ? "POSSIBLE" : undefined, isPublic: extra.isPublic });
  const setId = await addSet(showId, (await db.setType.findFirstOrThrow()).id, 1);
  const segmentIds: number[] = [];
  for (const [i, song] of songs.entries()) segmentIds.push(await addSegment(setId, String.fromCharCode(97 + i), song));
  return { showId, segmentIds };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});

afterAll(async () => {
  await counter.client.$disconnect();
});

describe("a song's Every performance list (HSA-535)", () => {
  it("lists a song played at 9 shows as 9 performances, oldest first, each with its squares", async () => {
    const work = await lyricWork();
    const other = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Next Song", workKindId: (await db.workKind.findFirstOrThrow()).id } })).id;
    // Made newest first, so the list's order comes from the show order, not from the IDs.
    const made: Array<{ showId: number; segmentIds: number[] }> = [];
    for (let day = 9; day >= 1; day--) made.push(await showWith(1978, day, day === 3 ? [{ workId: work.id, joins: true }, { workId: other }] : [{ workId: work.id }]));
    const third = made.find((one) => one.segmentIds.length === 2)!;
    await db.segment.update({ where: { id: third.segmentIds[0] }, data: { wordsVersionId: work.version } });
    await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: third.segmentIds[0], position: 1, passageId: work.passages[0] } });
    await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: third.segmentIds[0], position: 2, passageId: work.passages[2], notHeard: true } });

    const list = await workPerformances(work.id, db);
    expect(list).toHaveLength(9);
    expect(list.map((one) => one.date)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((day) => `1978-03-0${day}`));
    const row = list[2];
    expect(row.squares).toEqual(["sung", "notSung", "notHeard"]);
    expect(row.runsInto).toBe("Invented Next Song");
    expect(row.showHref).toContain(`row=seg-${third.segmentIds[0]}`);
    // A row with no words version has no squares, and one that stops runs into nothing.
    expect(list[0]).toMatchObject({ squares: null, runsInto: null });
    expect(row).toMatchObject({ segmentId: third.segmentIds[0], showId: third.showId });
  });

  it("marks an early and a late show on one date with E and L", async () => {
    const work = await lyricWork();
    await showWith(1979, 17, [{ workId: work.id }], { timeLabel: "Late" });
    await showWith(1979, 17, [{ workId: work.id }], { timeLabel: "Early" });
    expect((await workPerformances(work.id, db)).map((one) => one.date)).toEqual(["1979-03-17 E", "1979-03-17 L"]);
  });

  it("counts the header's shows as the song list's Shows column: no private show, no fragment", async () => {
    const work = await lyricWork();
    await showWith(1980, 1, [{ workId: work.id }]);
    await showWith(1981, 2, [{ workId: work.id }, { workId: work.id }]);
    await showWith(1982, 3, [{ workId: work.id }], { isPublic: false });
    await showWith(1983, 4, [{ workId: work.id, extent: "FRAGMENT" }]);
    const data = (await getWorkEditData(work.id, db))!;
    const column = (await workPageSummaries(db)).get(work.id)?.timesPlayed ?? 0;
    expect(column).toBe(2);
    expect(data.playedAt).toEqual({ shows: column, first: 1980, last: 1981 });
    // The list still shows every performance, the private show and the fragment too, each tagged with why the count leaves it out.
    expect(data.performances).toHaveLength(5);
    expect(data.performances.map((one) => one.tag)).toEqual([null, null, "not counted", "private", "fragment"]);
    expect(data.performances.filter((one) => one.tag === null)).toHaveLength(column);
  });

  it("marks a portion out of the version's order (a repeated chorus) as order, not as squares", async () => {
    const work = await lyricWork();
    const { segmentIds } = await showWith(1985, 6, [{ workId: work.id }]);
    await db.segment.update({ where: { id: segmentIds[0] }, data: { wordsVersionId: work.version } });
    for (const [i, passageId] of [work.passages[0], work.passages[1], work.passages[1]].entries()) {
      await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: segmentIds[0], position: i + 1, passageId } });
    }
    const [row] = await workPerformances(work.id, db);
    expect(row.squares).toBe("order");
    expect(row.version).toEqual({ id: work.version, places: work.passages });
  });

  it("loads the list of a song with 150 performances in a fixed number of queries", async () => {
    const work = await lyricWork();
    const other = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Other Song", workKindId: (await db.workKind.findFirstOrThrow()).id } })).id;
    const counted = async () => {
      counter.reset();
      const list = await workPerformances(work.id, counter.client);
      return { rows: list.length, queries: counter.count() };
    };
    await showWith(1960, 1, [{ workId: work.id, joins: true }, { workId: other }]);
    const one = await counted();
    expect(one.rows).toBe(1);
    for (let n = 1; n < 150; n++) await showWith(1960 + Math.floor(n / 28), 1 + (n % 28), [{ workId: work.id, joins: n % 2 === 0 }, { workId: other }]);
    const many = await counted();
    expect(many.rows).toBe(150);
    expect(many.queries).toBe(one.queries);
    // Building 150 shows one at a time takes most of the time: about 7 s on a Mac, near 30 s on a busy CI runner.
  }, 120_000);
});

describe("a change made in a song's panel (HSA-535)", () => {
  it("joins the show's draft, counts one change, saves to the show through the shared save, and shows in the squares", async () => {
    const work = await lyricWork();
    const { showId, segmentIds } = await showWith(1984, 5, [{ workId: work.id }]);
    await db.segment.update({ where: { id: segmentIds[0] }, data: { wordsVersionId: work.version } });
    // The song page opens the performance's show, as its list names it, and its row's draft key.
    expect((await workPerformances(work.id, db))[0]).toMatchObject({ segmentId: segmentIds[0], showId });
    const data = (await getShowEditData(showId))!;
    const { places } = await versionLyrics(work.version, db);
    const base = draftOfData(data);
    const changed = setPlaceState(base, `seg-${segmentIds[0]}`, places, 1, "sung");
    const changes = buildChanges(base, changed, data.setTypes, null, [], data.instruments);
    expect(countedChanges(changes, movedInShowDraft({ base, work: changed })).count).toBe(1);
    const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((change) => change.key))), evidence: { ownKnowledge: true } }, asAdmin);
    expect(result.status, JSON.stringify(result)).toBe("saved");
    const reread = draftOfData((await getShowEditData(showId))!);
    const switches = placeSwitches(reread.sets[0].segments[0], places)!.map((one) => one.state);
    expect(switches).toEqual(["notSung", "sung", "notSung"]);
    // The song's list reads the same states from the stored portion.
    expect((await workPerformances(work.id, db))[0].squares).toEqual(switches);
  });
});
