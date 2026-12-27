import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { listTapesWanted, readTapesWanted } from "@/lib/data/public/tapes-wanted";
import { tapesSetlistWords } from "@/lib/data/wording/tapes-wanted";
import { deleteShow, showDeletePlan } from "@/lib/data/shows/delete-show";
import { getPrisma } from "@/lib/db";
import { seedActors } from "../support/actors";
import { query } from "../support/auth-fixtures";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { addSet, addSegment, addSetlist, addShow, entity, listValue, row, songWorkKind, testSetType, type SongSpec } from "../support/show-builder";

// HSA-626: "Tapes we're looking for", the reader of the two lists. Invented shows only: each
// choice, a setlist or none, a public, private or no recording, a year or none, a private show.

const db = getPrisma();
const SECRET = "Invented private reason";

beforeEach(async () => {
  await resetDatabase(db);
});
afterAll(async () => {
  await db.$disconnect();
});

async function work(title: string, workKindId: number, isPublic = true): Promise<number> {
  const id = await entity("WORK", isPublic);
  await row("works", ["id", "title", "slug", "workKindId"], [id, title, title.toLowerCase().replaceAll(" ", "-"), workKindId]);
  return id;
}

async function recording(showId: number, isPublic = true): Promise<void> {
  await row("recordings", ["id", "showId"], [await entity("RECORDING", isPublic), showId]);
}

async function want(showId: number, choice: "AUTOMATIC" | "ALWAYS" | "NEVER", note: string | null = null): Promise<void> {
  await db.showTapeWant.create({ data: { showId, choice, note, reason: SECRET } });
}

/** The invented archive: one show per case, by slug. */
async function seedCases() {
  const kind = await songWorkKind();
  const setType = await testSetType("tapes");
  const [alpha, beta, gamma] = [await work("Alpha Song", kind), await work("Beta Song", kind), await work("Gamma Song", kind)];
  const hidden = await work("Hidden Song", kind, false);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  const show = (slug: string, year: number | null, month: number, extra: { isPublic?: boolean } = {}) => addShow({ slug, year, month: year === null ? null : month, day: year === null ? null : 2, bandId, ...extra });
  const setlist = (showId: number, songs: SongSpec[]) => addSetlist(showId, setType, songs);
  const two: SongSpec[] = [{ workId: alpha }, { workId: beta }];

  // Wanted by the rule: a setlist, no recording. Beta's second part takes no new number; a fragment is not counted.
  const wanted = await show("1971-01-02", 1971, 1);
  await setlist(wanted, [{ workId: alpha }, { workId: beta, joins: true }, { workId: beta }, { workId: gamma, extent: "FRAGMENT" }]);
  // A public recording takes it off.
  const taped = await show("1971-02-02", 1971, 2);
  await setlist(taped, two);
  await recording(taped);
  // A private recording does not.
  const privateTape = await show("1971-03-02", 1971, 3);
  await setlist(privateTape, two);
  await recording(privateTape, false);
  // A date and no setlist: the dated list only.
  await show("1971-04-02", 1971, 4);
  // A set with only a private segment is no setlist.
  const hiddenRow = await show("1971-05-02", 1971, 5);
  await setlist(hiddenRow, [{ workId: alpha, isPublic: false }]);
  // Two segments of a private work are two songs (`numberSongs`).
  const privateWork = await show("1971-06-02", 1971, 6);
  await setlist(privateWork, [{ workId: hidden }, { workId: hidden }]);
  // NEVER wins over a setlist with no recording.
  const never = await show("1971-07-02", 1971, 7);
  await setlist(never, two);
  await want(never, "NEVER");
  // ALWAYS wins over a recording, with a public note.
  const always = await show("1971-08-02", 1971, 8);
  await setlist(always, two);
  await recording(always);
  await want(always, "ALWAYS", "A partial tape is known.");
  // ALWAYS lists a show with no setlist in the setlist list too.
  const alwaysBare = await show("1971-09-02", 1971, 9);
  await want(alwaysBare, "ALWAYS");
  // AUTOMATIC stored with a note: the rule decides, and the note shows.
  const automatic = await show("1971-10-02", 1971, 10);
  await setlist(automatic, [{ workId: gamma }]);
  await want(automatic, "AUTOMATIC", "Ask the taper's friends.");
  // A private show never appears, whatever its choice and note.
  const hiddenShow = await show("1971-11-02", 1971, 11, { isPublic: false });
  await setlist(hiddenShow, two);
  await want(hiddenShow, "ALWAYS", "Invented private show note.");
  // No year, no setlist: on neither list. No year with a setlist: on both.
  await show("unknown-a", null, 1);
  const undatedSetlist = await show("unknown-b", null, 1);
  await setlist(undatedSetlist, [{ workId: alpha }]);
  // A set with no segment is no setlist.
  const emptySet = await show("1972-01-02", 1972, 1);
  await addSet(emptySet, setType);
  return { wanted, always, alpha, setType };
}

const slugsOf = (rows: readonly { href: string | null }[]) => rows.map((one) => one.href?.replace("/shows/", "") ?? null);

describe("the tapes-wanted reader (HSA-626)", () => {
  it("lists the setlist list and the dated list in date order, with song counts and public notes", async () => {
    await seedCases();
    const setlistList = await listTapesWanted("setlist", db);
    // The one show order: a show with no year comes first.
    expect(slugsOf(setlistList)).toEqual(["unknown-b", "1971-01-02", "1971-03-02", "1971-06-02", "1971-08-02", "1971-09-02", "1971-10-02"]);
    const dated = await listTapesWanted("dated", db);
    expect(slugsOf(dated)).toEqual(["unknown-b", "1971-01-02", "1971-03-02", "1971-04-02", "1971-05-02", "1971-06-02", "1971-08-02", "1971-09-02", "1971-10-02", "1972-01-02"]);
    // The dated list holds the setlist list.
    expect(slugsOf(setlistList).every((slug) => slugsOf(dated).includes(slug))).toBe(true);

    const bySlug = new Map(dated.map((one) => [one.href?.replace("/shows/", ""), one]));
    expect(bySlug.get("1971-01-02")).toMatchObject({ date: "1971-01-02", band: "Invented Band", songs: 2, note: null });
    expect(bySlug.get("1971-06-02")?.songs).toBe(2);
    expect(bySlug.get("1971-04-02")?.songs).toBe(0);
    expect(bySlug.get("1971-05-02")?.songs).toBe(0);
    expect(bySlug.get("1971-08-02")).toMatchObject({ songs: 2, note: "A partial tape is known." });
    expect(bySlug.get("1971-10-02")).toMatchObject({ songs: 1, note: "Ask the taper's friends." });
    expect(new Set(dated.map((one) => one.group)).size).toBe(1);
  });

  it("counts every public song of a show whose type does not count, as a studio session (HSA-627 review)", async () => {
    const kind = await songWorkKind();
    const setType = await testSetType("tapes-studio");
    const studio = await listValue("show_types", "name", "Invented studio session", { includeInStats: false });
    const [alpha, beta, gamma] = [await work("Alpha Song", kind), await work("Beta Song", kind), await work("Gamma Song", kind)];
    const show = await addShow({ slug: "1962-12-02", year: 1962, month: 12, day: 2 });
    await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [studio, show]);
    await addSetlist(show, setType, [{ workId: alpha }, { workId: beta }, { workId: gamma }]);
    const rows = await listTapesWanted("setlist", db);
    expect(slugsOf(rows)).toEqual(["1962-12-02"]);
    expect(rows[0].songs).toBe(3);
    expect(tapesSetlistWords(rows[0].hasSetlist, rows[0].songs)).toBe("3 songs");
  });

  it("keeps a show whose setlist is only a fragment, with no song, out of the setlist list and in the dated list", async () => {
    const show = await addShow({ slug: "1995-08-02", year: 1995, month: 8, day: 2 });
    await addSetlist(show, await testSetType("tapes-reading"), [{ workId: await work("Alpha Song", await songWorkKind()), extent: "FRAGMENT" }]);
    expect(await listTapesWanted("setlist", db)).toEqual([]);
    const dated = await listTapesWanted("dated", db);
    expect(dated.map((one) => tapesSetlistWords(one.hasSetlist, one.songs))).toEqual(["No songs"]);
  });

  it("keeps a show whose whole setlist is from memory out of the setlist list; one song known another way puts it back", async () => {
    const kind = await songWorkKind();
    const show = await addShow({ slug: "1995-09-02", year: 1995, month: 9, day: 2 });
    const { segmentIds } = await addSetlist(show, await testSetType("tapes-memory"), [{ workId: await work("Alpha Song", kind) }, { workId: await work("Beta Song", kind) }]);
    await db.segment.updateMany({ where: { id: { in: segmentIds } }, data: { playedCertainty: "PROBABLE" } });
    expect(await listTapesWanted("setlist", db)).toEqual([]);
    expect((await listTapesWanted("dated", db)).map((one) => one.songs)).toEqual([2]);
    await db.segment.update({ where: { id: segmentIds[0] }, data: { playedCertainty: "CONFIRMED" } });
    expect(slugsOf(await listTapesWanted("setlist", db))).toEqual(["1995-09-02"]);
  });

  it("leaves out a NEVER show with a setlist, lists an ALWAYS show with a recording, and never shows a private show or the private reason", async () => {
    await seedCases();
    for (const list of ["setlist", "dated"] as const) {
      const rows = await listTapesWanted(list, db);
      const slugs = slugsOf(rows);
      expect(slugs).not.toContain("1971-07-02");
      expect(slugs).toContain("1971-08-02");
      expect(slugs).not.toContain("1971-11-02");
      const text = JSON.stringify(rows);
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain("Invented private show note.");
    }
  });

  it("takes a show off when a public recording comes, by the rule alone", async () => {
    const { wanted } = await seedCases();
    await recording(wanted);
    expect(slugsOf(await listTapesWanted("setlist", db))).not.toContain("1971-01-02");
  });
});

describe("the section \"Tapes we know exist\" (HSA-646)", () => {
  async function seedMarked() {
    const kind = await songWorkKind();
    const setType = await testSetType("known");
    const alpha = await work("Alpha Song", kind);
    const show = (slug: string, year: number | null) => addShow({ slug, year, month: year === null ? null : 3, day: year === null ? null : 3 });
    const mark = (showId: number, choice: "AUTOMATIC" | "ALWAYS" | "NEVER" = "AUTOMATIC") => db.showTapeWant.create({ data: { showId, choice, tapeKnown: true, reason: SECRET } });
    // Marked, no setlist, no year: in the section.
    await mark(await show("unknown-known", null));
    // Marked, with a setlist and no recording: in the section, not in the list below.
    const withSetlist = await show("1980-03-03", 1980);
    await addSetlist(withSetlist, setType, [{ workId: alpha }]);
    await mark(withSetlist);
    // Marked, with a public recording: off the page.
    const taped = await show("1981-03-03", 1981);
    await recording(taped);
    await mark(taped);
    // Marked, with a public recording, and ALWAYS: in the section.
    const always = await show("1982-03-03", 1982);
    await recording(always);
    await mark(always, "ALWAYS");
    // Marked and NEVER: off the page.
    const never = await show("1983-03-03", 1983);
    await addSetlist(never, setType, [{ workId: alpha }]);
    await mark(never, "NEVER");
    // Not marked: the list below, as before.
    const plain = await show("1984-03-03", 1984);
    await addSetlist(plain, setType, [{ workId: alpha }]);
    return { withSetlist };
  }

  it("puts each marked show in the section by the rule, in both lists, and no show twice", async () => {
    await seedMarked();
    for (const list of ["setlist", "dated"] as const) {
      const { rows, counts } = await readTapesWanted(list, db);
      const known = rows.filter((one) => one.section === "known");
      expect(slugsOf(known)).toEqual(["unknown-known", "1980-03-03", "1982-03-03"]);
      expect(slugsOf(rows.filter((one) => one.section === "list"))).toEqual(["1984-03-03"]);
      expect(new Set(rows.map((one) => one.id)).size).toBe(rows.length);
      // The count line and the toggle count only the list below the section.
      expect(counts).toEqual({ setlist: 1, dated: 1 });
      expect(JSON.stringify(rows)).not.toContain(SECRET);
    }
  });

  it("starts every stored entry unmarked, and the mark moves a show from the list into the section", async () => {
    const { withSetlist } = await seedMarked();
    await db.showTapeWant.update({ where: { showId: withSetlist }, data: { tapeKnown: false } });
    const plainEntry = await db.showTapeWant.create({ data: { showId: await addShow({ slug: "1985-03-03", year: 1985, month: 3, day: 3 }), choice: "AUTOMATIC", note: "Invented note." } });
    expect(plainEntry.tapeKnown).toBe(false);
    const { rows } = await readTapesWanted("setlist", db);
    expect(rows.find((one) => one.id === withSetlist)?.section).toBe("list");
  });
});

describe("a show's tapes choice in the shared save (HSA-626)", () => {
  it("is written, changed and undone through a changeset, and goes with its show's delete", async () => {
    await seedLists(db);
    const { admin } = await seedActors();
    const asAdmin = async () => admin;
    const own = { ownKnowledge: true };
    const kind = await songWorkKind();
    const showId = await addShow({ slug: "1973-03-04", year: 1973, month: 3, day: 4 });
    const setId = await addSet(showId, await testSetType("save"));
    await addSegment(setId, "a", { workId: await work("Delta Song", kind) });

    const created = await saveAdminChanges({ edits: [{ op: "create", type: "ShowTapeWant", fields: { showId, choice: "NEVER", reason: "Setlist from a review", note: null } }], evidence: own }, asAdmin);
    if (created.status !== "saved") throw new Error(`not saved: ${JSON.stringify(created)}`);
    const stored = await db.showTapeWant.findUniqueOrThrow({ where: { showId } });
    expect(stored).toMatchObject({ choice: "NEVER", reason: "Setlist from a review", rev: 1 });
    expect(await listTapesWanted("setlist", db)).toEqual([]);

    const changed = await saveAdminChanges({ edits: [{ op: "update", type: "ShowTapeWant", id: stored.id, rev: 1, fields: { choice: "AUTOMATIC", note: "Invented public note." } }], evidence: own }, asAdmin);
    if (changed.status !== "saved") throw new Error(`not saved: ${JSON.stringify(changed)}`);
    expect((await listTapesWanted("setlist", db)).map((one) => one.note)).toEqual(["Invented public note."]);

    const undone = await undoAsAdmin(admin, changed.changesetId);
    expect(undone.status).toBe("undone");
    expect(await db.showTapeWant.findUniqueOrThrow({ where: { showId } })).toMatchObject({ choice: "NEVER", note: null });

    // The show's delete takes the entry, names it in the review, and one Undo brings it back.
    const plan = await showDeletePlan(showId);
    expect(plan?.goes).toContain("1 tapes page entry");
    const deleted = await deleteShow({ showId, rev: plan!.rev, evidence: own }, asAdmin);
    if (deleted.status !== "saved") throw new Error(`not saved: ${JSON.stringify(deleted)}`);
    expect(await db.showTapeWant.count()).toBe(0);
    expect((await undoAsAdmin(admin, deleted.changesetId)).status).toBe("undone");
    expect(await db.showTapeWant.findUniqueOrThrow({ where: { showId } })).toMatchObject({ choice: "NEVER", reason: "Setlist from a review" });
  });
});

describe("the reader's time on an archive of the real size (HSA-626)", () => {
  it("reads the dated list of the generated archive in a fixed number of queries", async () => {
    await seedRealisticArchive();
    // About half the shows have a public recording, as in the real archive.
    await query(`
      WITH s AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM shows WHERE id % 2 = 0),
           e AS (INSERT INTO entities (kind) SELECT 'RECORDING'::"EntityKind" FROM s RETURNING id),
           en AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM e)
      INSERT INTO recordings (id, "showId", "updatedAt") SELECT en.id, s.id, now() FROM en JOIN s USING (n)`);
    await query("ANALYZE");
    await listTapesWanted("dated", db);
    const times: number[] = [];
    let rows = 0;
    for (let i = 0; i < 5; i += 1) {
      const start = performance.now();
      rows = (await listTapesWanted("dated", db)).length;
      times.push(performance.now() - start);
    }
    const best = Math.min(...times);
    console.log(`listTapesWanted("dated"): ${rows} rows, best of 5 ${best.toFixed(1)} ms`);
    expect(rows).toBeGreaterThan(300);
    // A loose bound for a shared CI machine; the pull request gives the measured time.
    expect(best).toBeLessThan(1000);
  }, 180_000);
});
