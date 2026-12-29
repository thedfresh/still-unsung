import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { listedShowIds } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { listTapesWanted, readTapesWanted } from "@/lib/data/public/tapes-wanted";
import { tapesSetlistWords } from "@/lib/data/wording/tapes-wanted";
import { deleteShow, showDeletePlan } from "@/lib/data/shows/delete-show";
import { getPrisma } from "@/lib/db";
import { TAPES_VIEWS, type TapesView } from "@/lib/shows/tapes-wanted";
import { seedActors } from "../support/actors";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { addSet, addSegment, addSetlist, addShow, entity, listValue, row, songWorkKind, testSetType, type SongSpec } from "../support/show-builder";

// HSA-666 (with HSA-626 and HSA-646): "Hunter on tape", the reader of the three views. Invented
// shows only: each choice, a setlist or none, a public, private or no recording with its type,
// taper and links, a year or none, a private show.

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

async function person(name: string, isPublic = true): Promise<number> {
  const id = await entity("PERSON", isPublic);
  const key = name.toLowerCase().replaceAll(" ", "-");
  await row("people", ["id", "name", "key", "slug"], [id, name, key, key]);
  return id;
}

/** A recording of the show, with its type, taper and links (`[system, value]`). */
async function recording(showId: number, options: { isPublic?: boolean; type?: string; taperId?: number; links?: [number, string][] } = {}): Promise<number> {
  const type = options.type ? await listValue("recording_types", "name", options.type) : null;
  const id = await entity("RECORDING", options.isPublic ?? true);
  await row("recordings", ["id", "showId", "recordingTypeId", "taperId"], [id, showId, type, options.taperId ?? null]);
  for (const [system, value] of options.links ?? []) await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [id, system, value]);
  return id;
}

async function linkSystems() {
  return {
    archive: await listValue("link_systems", "name", "Live Music Archive", { purpose: "LISTEN", urlTemplate: "https://archive.org/details/{value}" }),
    youtube: await listValue("link_systems", "name", "YouTube", { purpose: "WATCH", urlTemplate: "https://www.youtube.com/watch?v={value}" }),
    etree: await listValue("link_systems", "name", "EtreeDB", { purpose: "IDENTIFY", urlTemplate: "https://db.etree.org/shn/{value}" }),
  };
}

async function want(showId: number, choice: "AUTOMATIC" | "ALWAYS" | "NEVER", note: string | null = null): Promise<void> {
  await db.showTapeWant.create({ data: { showId, choice, note, reason: SECRET } });
}

/** The invented archive: one show per case, by slug. */
async function seedCases() {
  const kind = await songWorkKind();
  const setType = await testSetType("tapes");
  const links = await linkSystems();
  const [alpha, beta, gamma] = [await work("Alpha Song", kind), await work("Beta Song", kind), await work("Gamma Song", kind)];
  const hidden = await work("Hidden Song", kind, false);
  const taper = await person("Invented Taper");
  const privateTaper = await person("Invented Private Taper", false);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  const show = (slug: string, year: number | null, month: number, extra: { isPublic?: boolean } = {}) => addShow({ slug, year, month: year === null ? null : month, day: year === null ? null : 2, bandId, ...extra });
  const setlist = (showId: number, songs: SongSpec[]) => addSetlist(showId, setType, songs);
  const two: SongSpec[] = [{ workId: alpha }, { workId: beta }];

  // Wanted by the rule: a setlist, no recording. Beta's second part takes no new number; a fragment is not counted.
  const wanted = await show("1971-01-02", 1971, 1);
  await setlist(wanted, [{ workId: alpha }, { workId: beta, joins: true }, { workId: beta }, { workId: gamma, extent: "FRAGMENT" }]);
  // A public recording puts it in the Recordings view only: a type, a taper, an archive item and a video; the etree ID is no link. A private recording of it never shows.
  const taped = await show("1971-02-02", 1971, 2);
  await setlist(taped, two);
  await recording(taped, { type: "SBD", taperId: taper, links: [[links.archive, "invented1971-02-02.sbd.flac16"], [links.etree, "12345"]] });
  await recording(taped, { type: "AUD", taperId: privateTaper, links: [[links.youtube, "inventedVid"]] });
  await recording(taped, { isPublic: false, type: "FM", links: [[links.archive, "invented-private-item"]] });
  // A private recording does not count.
  const privateTape = await show("1971-03-02", 1971, 3);
  await setlist(privateTape, two);
  await recording(privateTape, { isPublic: false });
  // A date and no setlist: the last view.
  await show("1971-04-02", 1971, 4);
  // A set with only a private segment is no setlist.
  const hiddenRow = await show("1971-05-02", 1971, 5);
  await setlist(hiddenRow, [{ workId: alpha, isPublic: false }]);
  // Two segments of a private work are two songs (`numberSongs`).
  const privateWork = await show("1971-06-02", 1971, 6);
  await setlist(privateWork, [{ workId: hidden }, { workId: hidden }]);
  // NEVER keeps a show with a setlist and no recording off the page.
  const never = await show("1971-07-02", 1971, 7);
  await setlist(never, two);
  await want(never, "NEVER");
  // ALWAYS keeps a show with a recording in the setlist view too, with a public note. Its recording has no link.
  const always = await show("1971-08-02", 1971, 8);
  await setlist(always, two);
  await recording(always);
  await want(always, "ALWAYS", "A partial tape is known.");
  // ALWAYS on a show with no setlist: the last view, as the rule has it.
  const alwaysBare = await show("1971-09-02", 1971, 9);
  await want(alwaysBare, "ALWAYS");
  // AUTOMATIC stored with a note: the rule decides, and the note shows.
  const automatic = await show("1971-10-02", 1971, 10);
  await setlist(automatic, [{ workId: gamma }]);
  await want(automatic, "AUTOMATIC", "Ask the taper's friends.");
  // A private show never appears, whatever its choice, note and recording.
  const hiddenShow = await show("1971-11-02", 1971, 11, { isPublic: false });
  await setlist(hiddenShow, two);
  await recording(hiddenShow, { links: [[links.archive, "invented-hidden-show-item"]] });
  await want(hiddenShow, "ALWAYS", "Invented private show note.");
  // No year and no setlist: the last view. No year with a setlist: the setlist view.
  await show("unknown-a", null, 1);
  const undatedSetlist = await show("unknown-b", null, 1);
  await setlist(undatedSetlist, [{ workId: alpha }]);
  // A set with no segment is no setlist.
  const emptySet = await show("1972-01-02", 1972, 1);
  await addSet(emptySet, setType);
  return { wanted, taped, always, alpha, setType, links };
}

const slugsOf = (rows: readonly { href: string | null }[]) => rows.map((one) => one.href?.replace("/shows/", "") ?? null);

describe("the tapes page's reader (HSA-666)", () => {
  it("lists each view in the show order, with the counts of all three", async () => {
    await seedCases();
    const views = Object.fromEntries(await Promise.all(TAPES_VIEWS.map(async (view) => [view, await readTapesWanted(view, db)] as const)));
    // The one show order: a show with no year comes first.
    expect(slugsOf(views.recordings.rows)).toEqual(["1971-02-02", "1971-08-02"]);
    expect(slugsOf(views.setlist.rows)).toEqual(["unknown-b", "1971-01-02", "1971-03-02", "1971-06-02", "1971-08-02", "1971-10-02"]);
    expect(slugsOf(views.none.rows)).toEqual(["unknown-a", "1971-04-02", "1971-05-02", "1971-09-02", "1972-01-02"]);
    for (const view of TAPES_VIEWS) expect(views[view].counts).toEqual({ recordings: 2, setlist: 6, none: 5 });

    const bySlug = new Map(views.setlist.rows.map((one) => [one.href?.replace("/shows/", ""), one]));
    expect(bySlug.get("1971-01-02")).toMatchObject({ date: "1971-01-02", band: "Invented Band", songs: 2, note: null, recordings: [] });
    expect(bySlug.get("1971-06-02")?.songs).toBe(2);
    expect(bySlug.get("1971-08-02")).toMatchObject({ songs: 2, note: "A partial tape is known." });
    expect(bySlug.get("1971-10-02")).toMatchObject({ songs: 1, note: "Ask the taper's friends." });
    expect(views.none.rows.map((one) => tapesSetlistWords(one.hasSetlist, one.songs))).toEqual(["No setlist known", "No setlist known", "No setlist known", "No setlist known", "No setlist known"]);
  });

  it("gives each public recording of a show its type, links and taper; never a private recording or a private taper's name", async () => {
    await seedCases();
    const rows = await listTapesWanted("recordings", db);
    const [taped, always] = rows;
    expect(taped.recordings).toEqual([
      { id: expect.any(Number), type: "SBD", taper: "Invented Taper", lengthMinutes: null, inCirculation: true, links: [{ label: "invented1971-02-02.sbd.flac16", url: "https://archive.org/details/invented1971-02-02.sbd.flac16" }] },
      { id: expect.any(Number), type: "AUD", taper: null, lengthMinutes: null, inCirculation: true, links: [{ label: "YouTube", url: "https://www.youtube.com/watch?v=inventedVid" }] },
    ]);
    // A recording with no public link: the page says "No public link yet".
    expect(always.recordings).toEqual([expect.objectContaining({ type: null, taper: null, links: [] })]);
    const text = JSON.stringify(rows);
    for (const secret of ["invented-private-item", "Invented Private Taper", "invented-hidden-show-item", "12345", SECRET]) expect(text).not.toContain(secret);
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

  it("puts a show whose setlist is only a fragment, with no song, in the last view", async () => {
    const show = await addShow({ slug: "1995-08-02", year: 1995, month: 8, day: 2 });
    await addSetlist(show, await testSetType("tapes-reading"), [{ workId: await work("Alpha Song", await songWorkKind()), extent: "FRAGMENT" }]);
    expect(await listTapesWanted("setlist", db)).toEqual([]);
    expect((await listTapesWanted("none", db)).map((one) => tapesSetlistWords(one.hasSetlist, one.songs))).toEqual(["No songs"]);
  });

  it("puts a show whose whole setlist is from memory in the setlist view (plan log, 2026-12-29)", async () => {
    const kind = await songWorkKind();
    const show = await addShow({ slug: "1995-09-02", year: 1995, month: 9, day: 2 });
    const { segmentIds } = await addSetlist(show, await testSetType("tapes-memory"), [{ workId: await work("Alpha Song", kind) }, { workId: await work("Beta Song", kind) }]);
    await db.segment.updateMany({ where: { id: { in: segmentIds } }, data: { playedCertainty: "PROBABLE" } });
    expect((await listTapesWanted("setlist", db)).map((one) => [slugsOf([one])[0], one.songs])).toEqual([["1995-09-02", 2]]);
    expect(await listTapesWanted("none", db)).toEqual([]);
  });

  it("puts every listed show in exactly one view, but an ALWAYS show with a recording (in two) and a NEVER show with none (in none)", async () => {
    await seedCases();
    const [index, listed] = await Promise.all([showIndex(db), listedShowIds(db).then((ids) => new Set(ids))]);
    const every = index.shows.filter((show) => show.hasPage && listed.has(show.id)).map((show) => show.slug);
    const held = new Map<string, TapesView[]>();
    for (const view of TAPES_VIEWS) for (const slug of slugsOf(await listTapesWanted(view, db))) held.set(slug!, [...(held.get(slug!) ?? []), view]);
    for (const slug of every) {
      const expected = slug === "1971-08-02" ? ["recordings", "setlist"] : slug === "1971-07-02" ? [] : [expect.any(String)];
      expect(held.get(slug!) ?? [], slug!).toEqual(expected);
    }
    // The private show is in no view.
    expect(held.has("1971-11-02")).toBe(false);
  });

  it("moves a show to the Recordings view when a public recording comes, by the rule alone", async () => {
    const { wanted } = await seedCases();
    await recording(wanted);
    expect(slugsOf(await listTapesWanted("setlist", db))).not.toContain("1971-01-02");
    expect(slugsOf(await listTapesWanted("recordings", db))).toContain("1971-01-02");
  });

  it("reads each view in the same number of queries, whatever the number of shows and recordings", async () => {
    const { setType, alpha, links } = await seedCases();
    const counter = queryCounter();
    try {
      const counts = async () => {
        const out: number[] = [];
        for (const view of TAPES_VIEWS) {
          counter.reset();
          await readTapesWanted(view, counter.client);
          out.push(counter.count());
        }
        return out;
      };
      const before = await counts();
      for (let day = 1; day <= 20; day += 1) {
        const showId = await addShow({ slug: `1975-03-${String(day).padStart(2, "0")}`, year: 1975, month: 3, day });
        await addSetlist(showId, setType, [{ workId: alpha }]);
        if (day % 2 === 0) await recording(showId, { type: "SBD", links: [[links.archive, `invented-item-${day}`]] });
      }
      const after = await counts();
      console.info(`tapes page reads (recordings, setlist, none): ${after.join(", ")} queries`);
      expect(after).toEqual(before);
    } finally {
      await counter.client.$disconnect();
    }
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
    // Marked, with a public recording: in the Recordings view only.
    const taped = await show("1981-03-03", 1981);
    await recording(taped);
    await mark(taped);
    // Marked, with a public recording, and ALWAYS: in the section too.
    const always = await show("1982-03-03", 1982);
    await recording(always);
    await mark(always, "ALWAYS");
    // Marked and NEVER: off the setlist view.
    const never = await show("1983-03-03", 1983);
    await addSetlist(never, setType, [{ workId: alpha }]);
    await mark(never, "NEVER");
    // Not marked: the list below, as before.
    const plain = await show("1984-03-03", 1984);
    await addSetlist(plain, setType, [{ workId: alpha }]);
    return { withSetlist };
  }

  it("puts each marked show in the setlist view's section by the rule, and no show twice", async () => {
    await seedMarked();
    const { rows, counts } = await readTapesWanted("setlist", db);
    expect(slugsOf(rows.filter((one) => one.section === "known"))).toEqual(["unknown-known", "1980-03-03", "1982-03-03"]);
    expect(slugsOf(rows.filter((one) => one.section === "list"))).toEqual(["1984-03-03"]);
    expect(new Set(rows.map((one) => one.id)).size).toBe(rows.length);
    // The tab counts the whole view, the section too.
    expect(counts).toEqual({ recordings: 2, setlist: 4, none: 0 });
    expect(slugsOf(await listTapesWanted("recordings", db))).toEqual(["1981-03-03", "1982-03-03"]);
    // No other view has the section.
    for (const view of ["recordings", "none"] as const) expect((await listTapesWanted(view, db)).every((one) => one.section === "list")).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(SECRET);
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

describe("the reader's time on an archive of the real size (HSA-666)", () => {
  it("reads each view of the generated archive", async () => {
    await seedRealisticArchive();
    // About half the shows have a public recording, as in the real archive.
    await query(`
      WITH s AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM shows WHERE id % 2 = 0),
           e AS (INSERT INTO entities (kind) SELECT 'RECORDING'::"EntityKind" FROM s RETURNING id),
           en AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM e)
      INSERT INTO recordings (id, "showId", "updatedAt") SELECT en.id, s.id, now() FROM en JOIN s USING (n)`);
    await query("ANALYZE");
    for (const view of TAPES_VIEWS) {
      await listTapesWanted(view, db);
      const times: number[] = [];
      let rows = 0;
      for (let i = 0; i < 5; i += 1) {
        const start = performance.now();
        rows = (await listTapesWanted(view, db)).length;
        times.push(performance.now() - start);
      }
      const best = Math.min(...times);
      console.log(`listTapesWanted("${view}"): ${rows} rows, best of 5 ${best.toFixed(1)} ms`);
      // Every generated show has a setlist, so the last view is empty here.
      if (view !== "none") expect(rows).toBeGreaterThan(200);
      // A loose bound for a shared CI machine; the pull request gives the measured time.
      expect(best).toBeLessThan(1000);
    }
  }, 180_000);
});
