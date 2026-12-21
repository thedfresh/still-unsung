import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { previewChanges } from "@/lib/data/changes/preview";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { resolve } from "@/lib/data/addresses/resolve";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
let agent: CurrentUser;
const own = { ownKnowledge: true };

type Kind = Parameters<typeof db.entity.create>[0]["data"]["kind"];
const entity = async (kind: Kind): Promise<number> => (await db.entity.create({ data: { kind } })).id;

async function person(name: string, key: string): Promise<number> {
  const id = await entity("PERSON");
  await db.person.create({ data: { id, name, key } });
  return id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
  const agentRow = await addUser({ email: "agent@example.test", role: "AGENT" });
  admin = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  agent = { id: agentRow.id, email: "agent@example.test", name: null, role: "AGENT", via: "token" };
});
afterAll(async () => {
  await db.$disconnect();
});

/** The words of a refused save: a refusal is thrown as an error, a conflict comes back as a result. */
const refusal = async (edits: unknown[], user: CurrentUser = admin): Promise<string> => {
  try {
    return JSON.stringify(await saveAdminChanges({ evidence: own, edits }, async () => user));
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
};

const saved = async (edits: unknown[], user: CurrentUser = admin) => {
  const result = await saveAdminChanges({ evidence: own, edits }, async () => user);
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
};
const undone = async (changesetId: number) => {
  const result = await undoAsAdmin(admin, changesetId);
  if (result.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(result)}`);
};

/** Every row of the tables a delete or a merge touches, without the version number and the write time. */
async function snapshot() {
  const strip = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  return {
    shows: strip(await db.show.findMany({ orderBy: { id: "asc" } })),
    sets: strip(await db.set.findMany({ orderBy: { id: "asc" } })),
    segments: strip(await db.segment.findMany({ orderBy: { id: "asc" } })),
    lineup: strip(await db.lineupEntry.findMany({ orderBy: { id: "asc" } })),
    instruments: await db.lineupInstrument.findMany({ orderBy: { id: "asc" } }),
    personInstruments: await db.personInstrument.findMany({ orderBy: { id: "asc" } }),
    bill: strip(await db.billEntry.findMany({ orderBy: { id: "asc" } })),
    vocals: strip(await db.vocalEntry.findMany({ orderBy: { id: "asc" } })),
    citations: strip(await db.citation.findMany({ orderBy: { id: "asc" } })),
    externalIds: strip(await db.externalId.findMany({ orderBy: { id: "asc" } })),
    references: strip(await db.reference.findMany({ orderBy: { id: "asc" } })),
    notes: strip(await db.note.findMany({ orderBy: { id: "asc" } })),
    attachments: await db.noteAttachment.findMany({ orderBy: { id: "asc" } }),
    people: strip(await db.person.findMany({ orderBy: { id: "asc" } })),
    entities: await db.entity.findMany({ orderBy: { id: "asc" }, select: { id: true, kind: true, isPublic: true, createdAt: true } }),
    addresses: await db.address.findMany({ orderBy: { path: "asc" }, select: { path: true, entityId: true } }),
  };
}

/** A show with a deep tree of parts, a note that a kept person shares, and a work that the show only points at. */
async function deepShow() {
  const setTypes = await db.setType.findMany({ where: { name: { in: ["Set", "Encore"] } }, orderBy: { id: "asc" } });
  const guitar = (await db.instrument.findFirstOrThrow()).id;
  const showId = await entity("SHOW");
  await db.show.create({ data: { id: showId, dateYear: 1978, dateMonth: 7, dateDay: 19, slug: "1978-07-19-early", orderOnDate: 1, showTypeId: await showTypeId(), legacyData: { raw: "invented" } } });
  const sets: number[] = [];
  for (const [position, type] of setTypes.entries()) {
    const id = await entity("SET");
    await db.set.create({ data: { id, showId, position: position + 1, setTypeId: type.id } });
    sets.push(id);
  }
  const segments: number[] = [];
  for (const [index, [setId, sortKey]] of ([[sets[0], "a"], [sets[0], "b"], [sets[1], "a"]] as const).entries()) {
    const id = await entity("SEGMENT");
    await db.segment.create({ data: { id, setId, sortKey, delivery: "SPOKEN", summary: `Invented talk ${index}.`, joinsNext: index === 0 ? "RUNS_INTO" : "STOPS" } });
    segments.push(id);
  }
  const bob = await person("Invented Bob", "invented-bob");
  const lineupIds: number[] = [];
  for (const where of [{ showId }, { setId: sets[1] }, { segmentId: segments[0] }]) {
    const id = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id, personId: bob, ...where } });
    await db.lineupInstrument.create({ data: { lineupEntryId: id, instrumentId: guitar } });
    lineupIds.push(id);
  }
  const billId = await entity("BILL_ENTRY");
  await db.billEntry.create({ data: { id: billId, showId, actPersonId: bob, role: "HEADLINER", position: 1 } });
  const vocalId = await entity("VOCAL_ENTRY");
  await db.vocalEntry.create({ data: { id: vocalId, segmentId: segments[0], personId: bob } });
  const sourceId = await entity("SOURCE");
  await db.source.create({ data: { id: sourceId, key: "invented-list", title: "Invented list" } });
  await db.citation.create({ data: { entityId: segments[2], sourceId, excerpt: "Invented excerpt" } });
  await db.externalId.create({ data: { entityId: showId, linkSystemId: (await db.linkSystem.findFirstOrThrow()).id, value: "invented-1" } });
  const referenceId = await entity("REFERENCE");
  await db.reference.create({ data: { id: referenceId, fromId: segments[0], toId: segments[2], referenceKindId: (await db.referenceKind.findFirstOrThrow()).id } });
  // One note goes with the show and its first segment. One note is also on the kept person.
  const goes = await db.note.create({ data: { body: "Invented remark." } });
  await db.noteAttachment.createMany({ data: [{ noteId: goes.id, entityId: showId }, { noteId: goes.id, entityId: segments[0] }] });
  const stays = await db.note.create({ data: { body: "Invented shared remark." } });
  await db.noteAttachment.createMany({ data: [{ noteId: stays.id, entityId: segments[2] }, { noteId: stays.id, entityId: bob }] });
  await db.address.createMany({ data: [{ path: "/shows/1978-07-19-early", entityId: showId }, { path: "/event/1978-07-19-early", entityId: showId }] });
  return { showId, sets, segments, lineupIds, bob, goes: goes.id, stays: stays.id, sourceId };
}

describe("delete with parts", () => {
  it("deletes a show with every part in one changeset, and an undo brings it all back identical", async () => {
    const ids = await deepShow();
    const before = await snapshot();
    const show = await db.show.findUniqueOrThrow({ where: { id: ids.showId } });
    const changesetsBefore = await db.changeset.count();
    const changesetId = await saved([{ op: "delete", type: "Show", id: ids.showId, rev: show.rev, withParts: true }]);

    expect(await db.show.count()).toBe(0);
    expect(await db.set.count()).toBe(0);
    expect(await db.segment.count()).toBe(0);
    expect(await db.lineupEntry.count()).toBe(0);
    expect(await db.lineupInstrument.count()).toBe(0);
    expect(await db.billEntry.count()).toBe(0);
    expect(await db.vocalEntry.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
    expect(await db.externalId.count()).toBe(0);
    expect(await db.reference.count()).toBe(0);
    // The note that only the show and its segment used goes. The shared note stays, with its other attachment.
    expect(await db.note.findUnique({ where: { id: ids.goes } })).toBeNull();
    expect(await db.noteAttachment.findMany({ where: { noteId: ids.stays } })).toHaveLength(1);
    // A record that the show only pointed at stays.
    expect(await db.person.findUnique({ where: { id: ids.bob } })).not.toBeNull();
    expect(await db.source.findUnique({ where: { id: ids.sourceId } })).not.toBeNull();
    expect(await db.address.count({ where: { entityId: null } })).toBe(2);
    // One action is one changeset.
    expect(await db.changeset.count({ where: { id: changesetId, path: "ADMIN", status: "APPLIED" } })).toBe(1);
    expect(await db.changeset.count()).toBe(changesetsBefore + 1);
    expect(await db.changesetItem.count({ where: { changesetId } })).toBeGreaterThan(15);

    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
    expect((await db.show.findUniqueOrThrow({ where: { id: ids.showId } })).legacyData).toEqual({ raw: "invented" });
  });

  it("refuses to delete a record that other records only point at, and names them", async () => {
    const ids = await deepShow();
    const workId = await entity("WORK");
    await db.work.create({ data: { id: workId, title: "Invented Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    await db.segment.update({ where: { id: ids.segments[1] }, data: { workId } });
    const work = await db.work.findUniqueOrThrow({ where: { id: workId } });
    const words = await refusal([{ op: "delete", type: "Work", id: workId, rev: work.rev, withParts: true }]);
    // HSA-402: the row is named by its song and show date, in the words of the admin's review.
    expect(words).toMatch(/^The work "Invented Song" cannot be deleted: 1 row plays it \(Invented Song, .+\)\. Move them to another record or delete them first\.$/);
    expect(await db.work.count()).toBe(1);
  });

  it("counts one delete with parts as one edit for an agent", async () => {
    const ids = await deepShow();
    const set = await db.set.findUniqueOrThrow({ where: { id: ids.sets[0] } });
    const preview = await previewChanges(agent, { evidence: own, edits: [{ op: "delete", type: "Set", id: set.id, rev: set.rev, withParts: true }] });
    expect(preview.warnings).toEqual([]);
    expect(preview.items.length).toBeGreaterThan(5);
    expect(preview.token).not.toBeNull();
  });

  it("takes recordings, a person's instruments, a band's members and periods, and a work with its display version", async () => {
    const ids = await deepShow();
    await db.recording.create({ data: { id: await entity("RECORDING"), showId: ids.showId } });
    const guitar = (await db.instrument.findFirstOrThrow()).id;
    const bobRow = await db.person.findUniqueOrThrow({ where: { id: ids.bob } });
    await db.personInstrument.create({ data: { personId: ids.bob, instrumentId: guitar } });
    const showRow = await db.show.findUniqueOrThrow({ where: { id: ids.showId } });
    await saved([{ op: "delete", type: "Show", id: ids.showId, rev: showRow.rev, withParts: true }]);
    expect(await db.recording.count()).toBe(0);
    await saved([{ op: "delete", type: "Person", id: ids.bob, rev: bobRow.rev, withParts: true }]);
    expect(await db.personInstrument.count()).toBe(0);

    const bandId = await entity("BAND");
    await db.band.create({ data: { id: bandId, name: "Invented Band" } });
    const memberId = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id: memberId, bandId, personId: await person("Invented Member", "invented-member") } });
    await db.period.create({ data: { id: await entity("PERIOD"), name: "Invented years", bandId } });
    const band = await db.band.findUniqueOrThrow({ where: { id: bandId } });
    await saved([{ op: "delete", type: "Band", id: bandId, rev: band.rev, withParts: true }]);
    expect(await db.lineupEntry.count({ where: { bandId } })).toBe(0);
    expect(await db.period.count()).toBe(0);

    // A merge drops the loser's outside ID when the survivor has the same one.
    const keeper = await person("Invented Keeper", "invented-keeper");
    const goner = await person("Invented Goner", "invented-goner");
    const system = (await db.linkSystem.findFirstOrThrow()).id;
    await db.externalId.createMany({ data: [{ entityId: keeper, linkSystemId: system, value: "same-1" }, { entityId: goner, linkSystemId: system, value: "same-1" }] });
    const gonerRow = await db.person.findUniqueOrThrow({ where: { id: goner } });
    const mergeId = await saved([{ op: "delete", type: "Person", id: goner, rev: gonerRow.rev, mergeInto: keeper }]);
    expect(await db.externalId.findMany({ select: { entityId: true, value: true } })).toEqual([{ entityId: keeper, value: "same-1" }]);
    await undone(mergeId);
    expect(await db.externalId.count()).toBe(2);

    const workId = await entity("WORK");
    await db.work.create({ data: { id: workId, title: "Invented Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    const versionId = await entity("VERSION");
    await db.version.create({ data: { id: versionId, workId, name: "Invented version" } });
    await db.work.update({ where: { id: workId }, data: { displayVersionId: versionId } });
    const work = await db.work.findUniqueOrThrow({ where: { id: workId } });
    const changesetId = await saved([{ op: "delete", type: "Work", id: workId, rev: work.rev, withParts: true }]);
    expect(await db.version.count()).toBe(0);
    await undone(changesetId);
    expect((await db.work.findUniqueOrThrow({ where: { id: workId } })).displayVersionId).toBe(versionId);
  });

  it("counts a delete with parts as one edit when the agent's action tool sends it", async () => {
    const ids = await deepShow();
    // Far more parts than the cap of 50 edits.
    await db.lineupEntry.createMany({ data: await Promise.all(Array.from({ length: 60 }, async () => ({ id: await entity("LINEUP_ENTRY"), showId: ids.showId, personId: ids.bob }))) });
    const edits = await buildActionEdits({ action: "delete_with_parts", type: "Show", id: ids.showId });
    expect(edits).toHaveLength(1);
    const preview = await previewChanges(agent, { evidence: own, edits });
    expect(preview.warnings).toEqual([]);
    expect(preview.items.length).toBeGreaterThan(60);
  });
});

describe("delete with parts: the creators of a linked source", () => {
  it("deletes a source linked to Zotero with its creators, and an undo brings the creators back", async () => {
    const bob = await person("Invented Author", "invented-author");
    const sourceId = await entity("SOURCE");
    await db.source.create({ data: { id: sourceId, key: "invented-book", title: "Invented Book", zoteroKey: "ZOTEROKEY1" } });
    await db.sourceCreator.createMany({
      data: [
        { sourceId, position: 1, name: "Invented Author", creatorType: "author", personId: bob },
        { sourceId, position: 2, name: "Second Author", creatorType: "author" },
      ],
    });
    const before = await db.sourceCreator.findMany({ orderBy: { id: "asc" } });
    const source = await db.source.findUniqueOrThrow({ where: { id: sourceId } });

    // A creator alone is still refused: the creators of a linked source are read-only.
    expect(await refusal([{ op: "delete", type: "SourceCreator", id: before[0].id }])).toContain("linked to Zotero");

    const changesetId = await saved([{ op: "delete", type: "Source", id: sourceId, rev: source.rev, withParts: true }]);
    expect(await db.source.count()).toBe(0);
    expect(await db.sourceCreator.count()).toBe(0);

    await undone(changesetId);
    expect(await db.sourceCreator.findMany({ orderBy: { id: "asc" } })).toEqual(before);
    expect((await db.source.findUniqueOrThrow({ where: { id: sourceId } })).zoteroKey).toBe("ZOTEROKEY1");
  });
});

describe("merge", () => {
  async function twoPeople() {
    const guitar = (await db.instrument.findFirstOrThrow()).id;
    const survivor = await person("Invented Survivor", "invented-survivor");
    const loser = await person("Invented Loser", "invented-loser");
    await db.person.update({ where: { id: survivor }, data: { slug: "invented-survivor" } });
    await db.person.update({ where: { id: loser }, data: { slug: "invented-loser" } });
    const showId = await entity("SHOW");
    await db.show.create({ data: { id: showId, dateYear: 1980, slug: "1980", showTypeId: await showTypeId() } });
    const lineupId = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id: lineupId, showId, personId: loser } });
    const noteOnLoser = await db.note.create({ data: { body: "Invented note on the loser." } });
    await db.noteAttachment.create({ data: { noteId: noteOnLoser.id, entityId: loser } });
    // Both own the guitar: the loser's row is a twin, so it goes. Only the loser has the second instrument.
    const second = (await db.instrument.findMany({ orderBy: { id: "asc" } }))[1].id;
    await db.personInstrument.createMany({ data: [{ personId: survivor, instrumentId: guitar }, { personId: loser, instrumentId: guitar }, { personId: loser, instrumentId: second }] });
    await db.address.createMany({
      data: [{ path: "/people/invented-loser", entityId: loser }, { path: "/musician/old-loser", entityId: loser }, { path: "/people/invented-survivor", entityId: survivor }],
    });
    return { survivor, loser, lineupId, noteOnLoser: noteOnLoser.id, second };
  }

  it("repoints every reference and every address to the survivor, in one hop, and an undo reverses it", async () => {
    const ids = await twoPeople();
    const before = await snapshot();
    const loser = await db.person.findUniqueOrThrow({ where: { id: ids.loser } });
    const changesetId = await saved([{ op: "delete", type: "Person", id: ids.loser, rev: loser.rev, mergeInto: ids.survivor }]);

    expect(await db.person.findUnique({ where: { id: ids.loser } })).toBeNull();
    expect((await db.person.findUniqueOrThrow({ where: { id: ids.survivor } })).slug).toBe("invented-survivor");
    expect((await db.lineupEntry.findUniqueOrThrow({ where: { id: ids.lineupId } })).personId).toBe(ids.survivor);
    expect((await db.noteAttachment.findFirstOrThrow({ where: { noteId: ids.noteOnLoser } })).entityId).toBe(ids.survivor);
    expect((await db.personInstrument.findMany({ where: { personId: ids.survivor } })).map((r) => r.instrumentId).sort()).toEqual([...new Set([(await db.instrument.findFirstOrThrow()).id, ids.second])].sort());
    expect(await db.personInstrument.count({ where: { personId: ids.loser } })).toBe(0);
    // Every old address, and the loser's own, points at the survivor.
    const paths = await db.address.findMany({ orderBy: { path: "asc" } });
    expect(paths.map((a) => [a.path, a.entityId])).toEqual([
      ["/musician/old-loser", ids.survivor],
      ["/people/invented-loser", ids.survivor],
      ["/people/invented-survivor", ids.survivor],
    ]);
    expect(await resolve("/people/invented-loser")).toEqual({ type: "redirect", status: 301, to: "/people/invented-survivor" });
    expect(await resolve("/musician/old-loser")).toEqual({ type: "redirect", status: 301, to: "/people/invented-survivor" });
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(1);

    await undone(changesetId);
    const after = await snapshot();
    // The loser's own path is kept as an address of the record, as after any delete and undo.
    expect(after).toEqual(before);
  });

  it("never merges Robert Hunter away, and an agent has no merge", async () => {
    const hunter = await person("Robert Hunter", "robert-hunter");
    const other = await person("Invented Other", "invented-other");
    const row = await db.person.findUniqueOrThrow({ where: { id: hunter } });
    expect(await refusal([{ op: "delete", type: "Person", id: hunter, rev: row.rev, mergeInto: other }])).toContain("Robert Hunter");
    expect(await db.person.count({ where: { id: hunter } })).toBe(1);
    // He may be the survivor.
    const otherRow = await db.person.findUniqueOrThrow({ where: { id: other } });
    await saved([{ op: "delete", type: "Person", id: other, rev: otherRow.rev, mergeInto: hunter }]);
    expect(await db.person.count({ where: { id: other } })).toBe(0);

    const third = await person("Invented Third", "invented-third");
    const thirdRow = await db.person.findUniqueOrThrow({ where: { id: third } });
    const agentTry = await previewChanges(agent, { evidence: own, edits: [{ op: "delete", type: "Person", id: third, rev: thirdRow.rev, mergeInto: hunter }] }).catch((e: unknown) => e);
    expect((agentTry as Error).message).toContain("no merge through the MCP tools");
    expect(await db.person.count({ where: { id: third } })).toBe(1);
  });

  it("merges two shows of one night: the loser's lineup and notes move, and its address forwards", async () => {
    const bob = await person("Invented Bob", "invented-bob");
    const make = async (slug: string, year: number) => {
      const id = await entity("SHOW");
      await db.show.create({ data: { id, dateYear: year, dateMonth: 4, dateDay: 11, slug, showTypeId: await showTypeId(), orderOnDate: 1 } });
      await db.address.create({ data: { path: `/shows/${slug}`, entityId: id } });
      return id;
    };
    const survivor = await make("1998-04-11", 1998);
    const loser = await make("1998-04-11-duplicate", 1998);
    await db.show.update({ where: { id: loser }, data: { orderOnDate: 2 } });
    const lineupId = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id: lineupId, showId: loser, personId: bob } });
    const note = await db.note.create({ data: { body: "Invented note." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: loser } });
    const row = await db.show.findUniqueOrThrow({ where: { id: loser } });
    await saved([{ op: "delete", type: "Show", id: loser, rev: row.rev, mergeInto: survivor }]);
    expect((await db.lineupEntry.findUniqueOrThrow({ where: { id: lineupId } })).showId).toBe(survivor);
    expect((await db.noteAttachment.findFirstOrThrow({ where: { noteId: note.id } })).entityId).toBe(survivor);
    expect((await db.show.findUniqueOrThrow({ where: { id: survivor } })).slug).toBe("1998-04-11");
    expect(await resolve("/shows/1998-04-11-duplicate")).toEqual({ type: "redirect", status: 301, to: "/shows/1998-04-11" });
  });

  it("keeps the surviving show's tapes entry when both shows of a merge have one, and one Undo brings the other back", async () => {
    const make = async (slug: string, order: number) => {
      const id = await entity("SHOW");
      await db.show.create({ data: { id, dateYear: 1999, dateMonth: 5, dateDay: 2, slug, showTypeId: await showTypeId(), orderOnDate: order } });
      await db.address.create({ data: { path: `/shows/${slug}`, entityId: id } });
      return id;
    };
    const survivor = await make("1999-05-02", 1);
    const loser = await make("1999-05-02-duplicate", 2);
    const kept = await db.showTapeWant.create({ data: { showId: survivor, choice: "ALWAYS", reason: "Invented reason.", note: "Invented note." } });
    const dropped = await db.showTapeWant.create({ data: { showId: loser, choice: "NEVER", reason: "Invented other reason." } });
    const row = await db.show.findUniqueOrThrow({ where: { id: loser } });
    const changeset = await saved([{ op: "delete", type: "Show", id: loser, rev: row.rev, mergeInto: survivor }]);
    expect(await db.showTapeWant.findMany({ select: { id: true, showId: true, choice: true } })).toEqual([{ id: kept.id, showId: survivor, choice: "ALWAYS" }]);
    await undone(changeset);
    expect((await db.showTapeWant.findUniqueOrThrow({ where: { id: dropped.id } })).showId).toBe(loser);
    expect((await db.showTapeWant.findUniqueOrThrow({ where: { id: kept.id } })).choice).toBe("ALWAYS");
  });

  it("moves the losing show's tapes entry when the surviving show has none", async () => {
    const make = async (slug: string, order: number) => {
      const id = await entity("SHOW");
      await db.show.create({ data: { id, dateYear: 1999, dateMonth: 5, dateDay: 3, slug, showTypeId: await showTypeId(), orderOnDate: order } });
      await db.address.create({ data: { path: `/shows/${slug}`, entityId: id } });
      return id;
    };
    const survivor = await make("1999-05-03", 1);
    const loser = await make("1999-05-03-duplicate", 2);
    const moved = await db.showTapeWant.create({ data: { showId: loser, choice: "ALWAYS", note: "Invented note." } });
    const row = await db.show.findUniqueOrThrow({ where: { id: loser } });
    await saved([{ op: "delete", type: "Show", id: loser, rev: row.rev, mergeInto: survivor }]);
    expect((await db.showTapeWant.findUniqueOrThrow({ where: { id: moved.id } })).showId).toBe(survivor);
  });

  it("refuses to merge a public record with a private one", async () => {
    const a = await person("Invented A", "invented-a");
    const b = await person("Invented B", "invented-b");
    await db.entity.update({ where: { id: b }, data: { isPublic: false } });
    const row = await db.person.findUniqueOrThrow({ where: { id: a } });
    expect(await refusal([{ op: "delete", type: "Person", id: a, rev: row.rev, mergeInto: b }])).toContain("public and the other is private");
    expect(await db.person.count({ where: { id: { in: [a, b] } } })).toBe(2);
  });

  it("keeps the very place name each show used when two places merge", async () => {
    const placeKind = (await db.placeKind.findFirstOrThrow()).id;
    const makePlace = async (name: string) => {
      const id = await entity("PLACE");
      await db.place.create({ data: { id, placeKindId: placeKind, slug: name } });
      const names = [];
      for (const [position, label] of [`${name} old`, `${name} new`].entries()) {
        names.push(await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name: label, position } }));
      }
      return { id, names };
    };
    const survivor = await makePlace("survivor");
    const loser = await makePlace("loser");
    const showId = await entity("SHOW");
    await db.show.create({ data: { id: showId, dateYear: 1980, slug: "1980", showTypeId: await showTypeId(), placeId: loser.id, placeNameId: loser.names[0].id } });
    // The loser has an old address, as after a rename.
    await db.address.create({ data: { path: "/places/loser-old", entityId: loser.id } });
    const places = async () => ({
      slugs: (await db.place.findMany({ orderBy: { id: "asc" }, select: { id: true, slug: true } })),
      addresses: await db.address.findMany({ orderBy: { path: "asc" }, select: { path: true, entityId: true } }),
      names: (await db.placeName.findMany({ orderBy: { id: "asc" }, select: { id: true, placeId: true, position: true } })),
    });
    const first = await places();
    const row = await db.place.findUniqueOrThrow({ where: { id: loser.id } });
    const changesetId = await saved([{ op: "delete", type: "Place", id: loser.id, rev: row.rev, mergeInto: survivor.id }]);
    const merged = await db.show.findUniqueOrThrow({ where: { id: showId } });
    expect([merged.placeId, merged.placeNameId]).toEqual([survivor.id, loser.names[0].id]);
    // The survivor keeps its slug and its latest name: the loser's names sit below its own.
    expect((await db.place.findUniqueOrThrow({ where: { id: survivor.id } })).slug).toBe("survivor");
    expect((await db.placeName.findFirstOrThrow({ where: { placeId: survivor.id }, orderBy: { position: "desc" } })).id).toBe(survivor.names[1].id);
    await undone(changesetId);
    const back = await db.show.findUniqueOrThrow({ where: { id: showId } });
    expect([back.placeId, back.placeNameId]).toEqual([loser.id, loser.names[0].id]);
    // Both slugs, every address and every name position are as they were.
    expect(await places()).toEqual(first);
  });

  it("refuses a source merge that would move the creators of a Zotero-linked source", async () => {
    const make = async (key: string, zoteroKey: string | null) => {
      const id = await entity("SOURCE");
      await db.source.create({ data: { id, key, title: key, ...(zoteroKey ? { zoteroKey } : {}) } });
      return id;
    };
    const survivor = await make("invented-survivor", "ZOTEROKEY2");
    const loser = await make("invented-loser", null);
    await db.sourceCreator.create({ data: { sourceId: loser, position: 1, name: "Invented Author", creatorType: "author" } });
    const row = await db.source.findUniqueOrThrow({ where: { id: loser } });
    expect(await refusal([{ op: "delete", type: "Source", id: loser, rev: row.rev, mergeInto: survivor }])).toContain("linked to Zotero");
    expect(await db.source.count()).toBe(2);
  });

  it("merges a creator that both sources have once, whatever its position", async () => {
    const make = async (key: string) => {
      const id = await entity("SOURCE");
      await db.source.create({ data: { id, key, title: key } });
      return id;
    };
    const survivor = await make("invented-survivor");
    const loser = await make("invented-loser");
    await db.sourceCreator.create({ data: { sourceId: survivor, position: 1, name: "Invented Author", creatorType: "author" } });
    await db.sourceCreator.createMany({ data: [{ sourceId: loser, position: 1, name: "Invented Author", creatorType: "author" }, { sourceId: loser, position: 2, name: "Invented Editor", creatorType: "editor" }] });
    const row = await db.source.findUniqueOrThrow({ where: { id: loser } });
    const changesetId = await saved([{ op: "delete", type: "Source", id: loser, rev: row.rev, mergeInto: survivor }]);
    expect((await db.sourceCreator.findMany({ where: { sourceId: survivor }, orderBy: { position: "asc" } })).map((c) => c.name)).toEqual(["Invented Author", "Invented Editor"]);
    await undone(changesetId);
    expect(await db.sourceCreator.count({ where: { sourceId: loser } })).toBe(2);
    expect(await db.sourceCreator.count({ where: { sourceId: survivor } })).toBe(1);
  });

  it("refuses to merge two records of different kinds or a record into itself", async () => {
    const a = await person("Invented A", "invented-a");
    const row = await db.person.findUniqueOrThrow({ where: { id: a } });
    expect(await refusal([{ op: "delete", type: "Person", id: a, rev: row.rev, mergeInto: a }])).toContain("itself");
    const set = await entity("BAND");
    await db.band.create({ data: { id: set, name: "Invented Band" } });
    expect(await refusal([{ op: "delete", type: "Person", id: a, rev: row.rev, mergeInto: set }])).toContain("does not exist");
    expect(await db.person.count({ where: { id: a } })).toBe(1);
  });
});
