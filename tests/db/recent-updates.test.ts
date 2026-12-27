import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { addUser } from "@/lib/data/users";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo, undoAsAdmin } from "@/lib/data/changes/undo";
import { applyChanges } from "@/lib/data/changes/apply";
import type { Tx } from "@/lib/data/changes/rows";
import { fillRecentUpdates } from "@/lib/data/updates/fill";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { agentActor } from "../support/actors";
import { resetDatabase } from "../support/reset-database";

// The rows of the updates page (HSA-652; data-model items 217, 218, 220). Invented data only.

const db = getPrisma();
const own = { ownKnowledge: true };
let admin: CurrentUser;
let agentId: string;
let ids: {
  show: number;
  set: number;
  encore: number;
  song: number;
  emptyShow: number;
  emptySet: number;
  tuneA: number;
  tuneB: number;
  secretTune: number;
  hall: number;
  hallName: number;
  otherHall: number;
  otherHallName: number;
  person: number;
  band: number;
  source: number;
  aud: number;
};

const entity = async (kind: string, open = true) => (await db.entity.create({ data: { kind: kind as never, isPublic: open } })).id;

async function seed() {
  const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  const showTypeId = (await db.showType.findFirstOrThrow({ where: { name: "Public performance" } })).id;
  const setTypeId = (await db.setType.findFirstOrThrow({ where: { name: "Set" } })).id;
  const encoreTypeId = (await db.setType.findFirstOrThrow({ where: { name: "Encore" } })).id;
  const workKindId = (await db.workKind.findFirstOrThrow({ where: { name: "song" } })).id;
  const placeKindId = (await db.placeKind.findFirstOrThrow({ where: { name: "hall" } })).id;
  const work = async (title: string, open = true) => {
    const id = await entity("WORK", open);
    await db.work.create({ data: { id, title, workKindId } });
    return id;
  };
  const place = async (name: string) => {
    const id = await entity("PLACE");
    await db.place.create({ data: { id, placeKindId } });
    const nameId = await entity("PLACE_NAME");
    await db.placeName.create({ data: { id: nameId, placeId: id, name, position: 1 } });
    return { id, nameId };
  };
  const show = async (day: number, place: { id: number; nameId: number }) => {
    const id = await entity("SHOW");
    await db.show.create({ data: { id, dateYear: 1979, dateMonth: 5, dateDay: day, placeId: place.id, placeNameId: place.nameId, showTypeId } });
    const set = await entity("SET");
    await db.set.create({ data: { id: set, showId: id, position: 1, setTypeId } });
    return { id, set };
  };
  const tuneA = await work("Invented Tune A");
  const tuneB = await work("Invented Tune B");
  const secretTune = await work("Secret Tune", false);
  const hall = await place("Invented Hall");
  const otherHall = await place("Other Hall");
  const main = await show(6, hall);
  const song = await entity("SEGMENT");
  await db.segment.create({ data: { id: song, setId: main.set, sortKey: "a", workId: tuneA } });
  const encore = await entity("SET");
  await db.set.create({ data: { id: encore, showId: main.id, position: 2, setTypeId: encoreTypeId } });
  const empty = await show(8, hall);
  const person = await entity("PERSON");
  await db.person.create({ data: { id: person, name: "Invented Player", key: "invented-player" } });
  const band = await entity("BAND");
  await db.band.create({ data: { id: band, name: "Invented Band" } });
  const source = await entity("SOURCE");
  await db.source.create({ data: { id: source, key: "invented-notebook", title: "Invented notebook" } });
  const aud = (await db.recordingType.findFirstOrThrow({ where: { name: "AUD" } })).id;
  ids = { show: main.id, set: main.set, encore, song, emptyShow: empty.id, emptySet: empty.set, tuneA, tuneB, secretTune, hall: hall.id, hallName: hall.nameId, otherHall: otherHall.id, otherHallName: otherHall.nameId, person, band, source, aud };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  await seed();
});
afterAll(async () => {
  await db.$disconnect();
});

/** Save one admin change; returns its changeset ID. */
async function save(edits: unknown[]): Promise<number> {
  const result = await saveAdminChanges({ edits, evidence: own }, async () => admin);
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

async function undo(changesetId: number): Promise<number> {
  const result = await undoAsAdmin(admin, changesetId);
  if (result.status !== "undone") throw new Error(`undo refused: ${result.messages.join(" ")}`);
  return result.changesetId;
}

/** The rows of one change, without their own IDs and times. */
async function rowsOf(changesetId: number) {
  return db.recentUpdate.findMany({ where: { changesetId }, orderBy: { id: "asc" }, select: { kind: true, firstShowId: true, showId: true, line: true, namedIds: true } });
}

const rev = async (type: "show" | "segment", id: number): Promise<number> =>
  type === "show" ? (await db.show.findUniqueOrThrow({ where: { id } })).rev : (await db.segment.findUniqueOrThrow({ where: { id } })).rev;
const addSong = (setId: number, workId: number | null, after?: number) => ({ op: "create", type: "Segment", ...(after ? { after } : {}), fields: { setId, workId, ...(after ? {} : { sortKey: "m" }) } });

describe("the listed types", () => {
  it("a new show is a new date, with no line", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const change = await save([{ op: "create", type: "Show", ref: "s", fields: { dateYear: 1980, dateMonth: 2, dateDay: 4, showTypeId } }]);
    const created = await db.changesetItem.findFirstOrThrow({ where: { changesetId: change, tableName: "shows" } });
    expect(await rowsOf(change)).toEqual([{ kind: "NEW_DATE", firstShowId: created.recordId, showId: created.recordId, line: null, namedIds: [] }]);
  });

  it("songs added to a show that had none are a new setlist, with no line", async () => {
    const change = await save([addSong(ids.emptySet, ids.tuneA)]);
    expect(await rowsOf(change)).toEqual([{ kind: "NEW_SETLIST", firstShowId: ids.emptyShow, showId: ids.emptyShow, line: null, namedIds: [ids.tuneA] }]);
  });

  it("a song added to a show that had some is a setlist correction that names the song and the set", async () => {
    const change = await save([addSong(ids.encore, ids.tuneB)]);
    expect(await rowsOf(change)).toEqual([{ kind: "SETLIST_CORRECTION", firstShowId: ids.show, showId: ids.show, line: "Added “Invented Tune B” to Encore", namedIds: [ids.tuneB] }]);
    // A show's one plain set has no label.
    const plain = await save([addSong(ids.set, ids.tuneA, ids.song)]);
    expect((await rowsOf(plain))[0].line).toBe("Added “Invented Tune A”");
  });

  it("a removed song, a changed song and a large rework each get their line", async () => {
    const replaced = await save([{ op: "update", type: "Segment", id: ids.song, rev: await rev("segment", ids.song), fields: { workId: ids.tuneB } }]);
    expect((await rowsOf(replaced))[0]).toMatchObject({ kind: "SETLIST_CORRECTION", line: "Changed “Invented Tune A” to “Invented Tune B”" });
    expect((await rowsOf(replaced))[0].namedIds.sort()).toEqual([ids.tuneA, ids.tuneB].sort());
    const many = await save([addSong(ids.set, ids.tuneA, ids.song), addSong(ids.set, ids.tuneA, ids.song), addSong(ids.set, ids.tuneB, ids.song)]);
    expect((await rowsOf(many))[0]).toMatchObject({ kind: "SETLIST_CORRECTION", line: "3 songs changed" });
    const removed = await save([{ op: "delete", type: "Segment", id: ids.song, rev: await rev("segment", ids.song) }]);
    expect((await rowsOf(removed))[0]).toMatchObject({ kind: "SETLIST_CORRECTION", line: "Removed “Invented Tune B”" });
  });

  it("a moved date, a venue change and a canceled show give the old and the new value", async () => {
    const moved = await save([{ op: "update", type: "Show", id: ids.show, rev: await rev("show", ids.show), fields: { dateDay: 7 } }]);
    expect(await rowsOf(moved)).toEqual([{ kind: "DATE_VENUE_CORRECTION", firstShowId: ids.show, showId: ids.show, line: "Date moved from May 6, 1979 to May 7, 1979", namedIds: [] }]);
    const venue = await save([{ op: "update", type: "Show", id: ids.show, rev: await rev("show", ids.show), fields: { placeId: ids.otherHall, placeNameId: ids.otherHallName } }]);
    expect(await rowsOf(venue)).toEqual([{ kind: "DATE_VENUE_CORRECTION", firstShowId: ids.show, showId: ids.show, line: "Venue changed from Invented Hall to Other Hall", namedIds: [ids.hall, ids.otherHall] }]);
    const canceled = await save([{ op: "update", type: "Show", id: ids.show, rev: await rev("show", ids.show), fields: { status: "CANCELED" } }]);
    expect((await rowsOf(canceled))[0]).toMatchObject({ kind: "DATE_VENUE_CORRECTION", line: "Show canceled" });
  });

  it("a recording added names the recording", async () => {
    const change = await save([{ op: "create", type: "Recording", ref: "r", fields: { showId: ids.show, recordingTypeId: ids.aud } }]);
    const recording = await db.recording.findFirstOrThrow();
    expect(await rowsOf(change)).toEqual([{ kind: "RECORDING_ADDED", firstShowId: ids.show, showId: ids.show, line: "AUD recording", namedIds: [recording.id] }]);
  });
});

describe("the counted types", () => {
  it("start times, who played, show notes, song credits and sources each store a row with no line", async () => {
    const roleId = (await db.creditRole.findFirstOrThrow({ where: { name: "words" } })).id;
    const time = await save([{ op: "update", type: "Show", id: ids.show, rev: await rev("show", ids.show), fields: { timeLabel: "Late" } }]);
    expect((await rowsOf(time)).map((row) => [row.kind, row.showId, row.line])).toEqual([["START_TIME", ids.show, null]]);
    const played = await save([
      { op: "create", type: "LineupEntry", fields: { showId: ids.show, personId: ids.person } },
      { op: "create", type: "BillEntry", fields: { showId: ids.show, actBandId: ids.band, role: "OPENER", position: 2 } },
    ]);
    expect(await rowsOf(played)).toEqual([{ kind: "WHO_PLAYED", firstShowId: ids.show, showId: ids.show, line: null, namedIds: [ids.person, ids.band] }]);
    const note = await save([
      { op: "create", type: "Note", ref: "n", fields: { body: "An invented public note.", isPublic: true } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: ids.song } },
    ]);
    expect((await rowsOf(note)).map((row) => [row.kind, row.showId])).toEqual([["SHOW_NOTES", ids.show]]);
    const credit = await save([{ op: "create", type: "Credit", fields: { workId: ids.tuneA, personId: ids.person, roleId, kind: "AS_CREDITED" } }]);
    expect(await rowsOf(credit)).toEqual([{ kind: "SONG_CREDITS", firstShowId: null, showId: null, line: null, namedIds: [ids.tuneA, ids.person] }]);
    const cited = await save([{ op: "create", type: "Citation", fields: { entityId: ids.song, sourceId: ids.source } }]);
    expect(await rowsOf(cited)).toEqual([{ kind: "SOURCES", firstShowId: ids.show, showId: ids.show, line: null, namedIds: [ids.source, ids.song] }]);
  });

  it("a change of no listed or counted type stores no row: stage talk, a segment summary", async () => {
    const talk = await save([{ op: "create", type: "Segment", after: ids.song, fields: { setId: ids.set, delivery: "SPOKEN" } }]);
    expect(await rowsOf(talk)).toEqual([]);
    const summary = await save([{ op: "update", type: "Segment", id: ids.song, rev: await rev("segment", ids.song), fields: { summary: "An invented summary." } }]);
    expect(await rowsOf(summary)).toEqual([]);
  });
});

describe("who gets rows", () => {
  it("an agent's save stores its rows, and so does the admin's apply of an agent's preview", async () => {
    const agent = agentActor(agentId);
    const own1 = await previewChanges(agent, { evidence: own, edits: [addSong(ids.set, ids.tuneB, ids.song)] });
    const applied = await applyChanges(agent, own1.token!);
    if (!applied.ok) throw new Error("apply failed");
    expect((await rowsOf(applied.changesetId)).map((row) => row.kind)).toEqual(["SETLIST_CORRECTION"]);
  });

  it("a preview and a trial run store nothing", async () => {
    await previewChanges(admin, { evidence: own, edits: [addSong(ids.set, ids.tuneB, ids.song)] });
    const change = await save([addSong(ids.emptySet, ids.tuneA)]);
    const before = await db.recentUpdate.count();
    await previewUndo(admin, change);
    expect(await db.recentUpdate.count()).toBe(before);
    expect(await db.recentUpdate.count({ where: { changeset: { status: "PREVIEWED" } } })).toBe(0);
  });

  it("a change of a listed type gets its row whatever its public mark (item 217)", async () => {
    const change = await save([{ op: "create", type: "Recording", fields: { showId: ids.show, recordingTypeId: ids.aud } }]);
    expect((await db.changeset.findUniqueOrThrow({ where: { id: change } })).isPublic).toBe(false);
    expect((await rowsOf(change)).map((row) => row.kind)).toEqual(["RECORDING_ADDED"]);
    // A mark set by hand changes nothing either: the fill-in reads the type, not the mark.
    await db.changeset.update({ where: { id: change }, data: { isPublic: true } });
    await db.recentUpdate.deleteMany();
    await fillRecentUpdates(db as unknown as Tx);
    expect((await rowsOf(change)).map((row) => row.kind)).toEqual(["RECORDING_ADDED"]);
  });
});

describe("private records", () => {
  it("no private record, field or note reaches a row or a line", async () => {
    // A song of a private work, a private recording, a private note and a change to a private show.
    const secret = await save([addSong(ids.set, ids.secretTune, ids.song)]);
    expect(await rowsOf(secret)).toEqual([]);
    const hidden = await save([{ op: "create", type: "Recording", fields: { showId: ids.show, recordingTypeId: ids.aud, isPublic: false } }]);
    expect(await rowsOf(hidden)).toEqual([]);
    const note = await save([
      { op: "create", type: "Note", ref: "n", fields: { body: "Zzprivate invented note.", isPublic: false } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: ids.show } },
    ]);
    expect(await rowsOf(note)).toEqual([]);
    const words = await save([{ op: "update", type: "Segment", id: ids.song, rev: await rev("segment", ids.song), fields: { wordsAsHeard: "Zzprivate words." } }]);
    expect(await rowsOf(words)).toEqual([]);
    await db.entity.update({ where: { id: ids.show }, data: { isPublic: false } });
    const privateShow = await save([addSong(ids.set, ids.tuneB, ids.song)]);
    expect(await rowsOf(privateShow)).toEqual([]);
    const all = await db.recentUpdate.findMany();
    expect(JSON.stringify(all)).not.toContain("Zzprivate");
    expect(JSON.stringify(all)).not.toContain("Secret Tune");
  });

  it("each row holds the records its line names", async () => {
    const change = await save([
      addSong(ids.set, ids.tuneB, ids.song),
      { op: "update", type: "Show", id: ids.show, rev: await rev("show", ids.show), fields: { placeId: ids.otherHall, placeNameId: ids.otherHallName } },
    ]);
    const rows = await rowsOf(change);
    expect(rows.find((row) => row.kind === "SETLIST_CORRECTION")?.namedIds).toEqual([ids.tuneB]);
    expect(rows.find((row) => row.kind === "DATE_VENUE_CORRECTION")?.namedIds).toEqual([ids.hall, ids.otherHall]);
  });
});

describe("undo", () => {
  it("an undo removes the rows of the change it undoes, and undoing the undo puts them back", async () => {
    const change = await save([addSong(ids.set, ids.tuneB, ids.song)]);
    const rows = await rowsOf(change);
    expect(rows).toHaveLength(1);
    const undoId = await undo(change);
    expect(await rowsOf(change)).toEqual([]);
    expect(await rowsOf(undoId)).toEqual([]);
    const again = await undo(undoId);
    expect(await rowsOf(change)).toEqual(rows);
    expect(await rowsOf(again)).toEqual([]);
  });
});

describe("merged and deleted shows", () => {
  it("after a merge, the rows of the show that went point to the show that is left; an undo points them back", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow({ where: { name: "Public performance" } })).id;
    const loser = await entity("SHOW");
    await db.show.create({ data: { id: loser, dateYear: 1979, dateMonth: 5, dateDay: 6, orderOnDate: 2, showTypeId } });
    await db.show.update({ where: { id: ids.show }, data: { orderOnDate: 1 } });
    const added = await save([{ op: "create", type: "Recording", fields: { showId: loser, recordingTypeId: ids.aud } }]);
    expect((await rowsOf(added))[0]).toMatchObject({ firstShowId: loser, showId: loser });
    const merge = await save([{ op: "delete", type: "Show", id: loser, rev: await rev("show", loser), mergeInto: ids.show }]);
    expect((await rowsOf(added))[0]).toMatchObject({ firstShowId: loser, showId: ids.show });
    // The merge itself names no dead page.
    for (const row of await rowsOf(merge)) expect(row.showId).not.toBe(loser);
    await undo(merge);
    expect((await rowsOf(added))[0]).toMatchObject({ firstShowId: loser, showId: loser });
  });

  it("after a delete, the rows of the show point to no show", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const made = await save([{ op: "create", type: "Show", ref: "s", fields: { dateYear: 1981, dateMonth: 1, dateDay: 2, showTypeId } }]);
    const [row] = await rowsOf(made);
    const id = row.firstShowId as number;
    await save([{ op: "delete", type: "Show", id, rev: await rev("show", id), withParts: true }]);
    expect((await rowsOf(made))[0]).toMatchObject({ kind: "NEW_DATE", firstShowId: id, showId: null });
  });
});

describe("the fill-in of past changes", () => {
  it("fills in the rows a save would have stored, and a second run changes nothing", async () => {
    const changes = [
      await save([addSong(ids.emptySet, ids.tuneA)]),
      await save([addSong(ids.set, ids.tuneB, ids.song)]),
      await save([{ op: "update", type: "Show", id: ids.show, rev: await rev("show", ids.show), fields: { dateDay: 9 } }]),
      await save([{ op: "create", type: "Recording", fields: { showId: ids.show, recordingTypeId: ids.aud } }]),
    ];
    // A later change, already undone: its rows stay away.
    await undo(await save([{ op: "delete", type: "Segment", id: ids.song, rev: await rev("segment", ids.song) }]));
    const stored = await Promise.all(changes.map(rowsOf));
    await db.recentUpdate.deleteMany();
    const first = await fillRecentUpdates(db as unknown as Tx);
    expect(await Promise.all(changes.map(rowsOf))).toEqual(stored);
    expect(first.rows).toBe(stored.flat().length);
    const snapshot = await db.recentUpdate.findMany({ orderBy: { id: "asc" } });
    const second = await fillRecentUpdates(db as unknown as Tx);
    expect(second.rows).toBe(0);
    expect(await db.recentUpdate.findMany({ orderBy: { id: "asc" } })).toEqual(snapshot);
  });
});
