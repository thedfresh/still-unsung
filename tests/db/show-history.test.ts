import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { seedActors } from "../support/actors";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";
import { IMPORT_ACTOR_EMAIL } from "@/lib/changes/import-actor";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { showHistory, type HistoryQuery } from "@/lib/data/shows/edit-history";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";

// HSA-357: the History tab of the show editor. Every saved change to a show and its records, newest
// first, 20 at a time, by who made it and by record, in a fixed number of queries. Invented data only.

const db = getPrisma();
let admin: CurrentUser;
let agent: CurrentUser;
let importer: CurrentUser;
let showId: number;
let otherShowId: number;
let setId: number;
let segmentId: number;

type Edit = Record<string, unknown>;

/** Save the edits as `user`: an admin through the admin's save, the agent through preview and apply. Returns the change's number. */
async function save(user: CurrentUser, edits: Edit[]): Promise<number> {
  const evidence = { ownKnowledge: true };
  if (user.role === "AGENT") {
    const preview = await previewChanges(user.id, { evidence, edits });
    const applied = await applyChanges(user.id, preview.token as string);
    if (!applied.ok) throw new Error(`not applied: ${JSON.stringify(applied)}`);
    return applied.changesetId;
  }
  const result = await saveAdminChanges({ edits, evidence }, async () => user);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
}

const rev = async (type: "Show" | "Set" | "Segment", id: number) => {
  const where = { where: { id }, select: { rev: true } };
  const row = type === "Show" ? await db.show.findUniqueOrThrow(where) : type === "Set" ? await db.set.findUniqueOrThrow(where) : await db.segment.findUniqueOrThrow(where);
  return row.rev;
};

const ALL: HistoryQuery = { who: "all", recordId: null, offset: 0 };
const ids = async (query: Partial<HistoryQuery> = {}, viewer = admin) => (await showHistory(showId, viewer.id, { ...ALL, ...query }))!.entries.map((e) => e.changesetId);

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin, agent } = await seedActors());
  const row = await addUser({ email: IMPORT_ACTOR_EMAIL, role: "ADMIN" });
  importer = { id: row.id, email: IMPORT_ACTOR_EMAIL, name: null, role: "ADMIN", via: "session" };
  showId = await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14 });
  otherShowId = await addShow({ slug: "1981-03-15", year: 1981, month: 3, day: 15 });
  setId = await addSet(showId, (await db.setType.findFirstOrThrow()).id);
  const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
  segmentId = await addSegment(setId, "m", { workId });
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the show's history (HSA-357)", () => {
  it("lists a change to each kind of record of the show, newest first, and no change to another show", async () => {
    const person = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-guest", name: "Invented Guest" } })).id;
    const kindId = (await db.referenceKind.findFirstOrThrow()).id;
    const made: Record<string, number> = {};
    // What hangs from a row: its words version (a variant is ticked only from it), a verse and a motif.
    const workId = (await db.segment.findUniqueOrThrow({ where: { id: segmentId }, select: { workId: true } })).workId as number;
    const version = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "invented version" } })).id;
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: version } });
    const variant = (await db.variant.create({ data: { id: await entity("VARIANT"), versionId: version, name: "invented ending" } })).id;
    const verse = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label: "verse 1" } })).id;
    const motif = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label: "lantern", kind: "MOTIF", motifKey: "lantern" } })).id;
    const instrument = await db.instrument.create({ data: { name: "invented-kazoo", displayName: "Invented kazoo" } });
    made.show = await save(admin, [{ op: "update", type: "Show", id: showId, rev: await rev("Show", showId), fields: { billedAs: "Invented Name" } }]);
    made.other = await save(admin, [{ op: "update", type: "Show", id: otherShowId, rev: await rev("Show", otherShowId), fields: { billedAs: "Elsewhere" } }]);
    made.set = await save(admin, [{ op: "update", type: "Set", id: setId, rev: await rev("Set", setId), fields: { pageText: "About the set." } }]);
    made.segment = await save(admin, [{ op: "update", type: "Segment", id: segmentId, rev: await rev("Segment", segmentId), fields: { extent: "PARTIAL" } }]);
    made.bill = await save(admin, [{ op: "create", type: "BillEntry", fields: { showId, actPersonId: person, role: "OPENER", position: 1 } }]);
    made.lineup = await save(admin, [{ op: "create", type: "LineupEntry", fields: { showId, personId: person } }]);
    made.vocal = await save(admin, [{ op: "create", type: "VocalEntry", fields: { segmentId, personId: person, role: "HARMONY" } }]);
    made.note = await save(admin, [
      { op: "create", type: "Note", ref: "n", fields: { body: "An invented note." } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: segmentId } },
    ]);
    made.mention = await save(admin, [{ op: "create", type: "Reference", fields: { fromId: setId, toId: person, referenceKindId: kindId } }]);
    const source = await db.source.create({ data: { id: await entity("SOURCE"), key: "invented-source", title: "Invented Notebook" } });
    made.citation = await save(admin, [{ op: "create", type: "Citation", fields: { entityId: segmentId, sourceId: source.id, aspect: "SEGMENT_IDENTIFICATION" } }]);
    // A deleted bill row still shows its changes: its stored state names the show.
    const bill = await db.billEntry.findFirstOrThrow({ where: { showId } });
    made.deleted = await save(admin, [{ op: "delete", type: "BillEntry", id: bill.id, rev: bill.rev }]);
    const note = await db.note.findFirstOrThrow();
    made.noteEdit = await save(admin, [{ op: "update", type: "Note", id: note.id, rev: note.rev, fields: { body: "An edited note." } }]);

    // What hangs from a row or a lineup entry, and the lineup entries of a set and of a row.
    made.portion = await save(admin, [{ op: "create", type: "PortionEntry", fields: { segmentId, position: 1, passageId: verse } }]);
    made.variant = await save(admin, [{ op: "create", type: "SegmentVariant", fields: { segmentId, variantId: variant } }]);
    made.rendition = await save(admin, [{ op: "create", type: "Rendition", fields: { segmentId, description: "Sung slower." } }]);
    made.appearance = await save(admin, [{ op: "create", type: "Appearance", fields: { segmentId, passageId: motif } }]);
    made.setLineup = await save(admin, [{ op: "create", type: "LineupEntry", fields: { setId, personId: person } }]);
    made.rowLineup = await save(admin, [{ op: "create", type: "LineupEntry", fields: { segmentId, personId: person } }]);
    const rowLineup = await db.lineupEntry.findFirstOrThrow({ where: { segmentId } });
    const setLineup = await db.lineupEntry.findFirstOrThrow({ where: { setId } });
    made.instrument = await save(admin, [{ op: "create", type: "LineupInstrument", fields: { lineupEntryId: rowLineup.id, instrumentId: instrument.id } }]);

    const { other, ...mine } = made;
    expect(await ids()).toEqual(Object.values(mine).sort((a, b) => b - a));
    expect(await ids()).not.toContain(other);

    // One record: its own changes and what hangs from it.
    const newest = (...changes: number[]) => changes.sort((a, b) => b - a);
    expect(await ids({ recordId: segmentId })).toEqual(newest(made.noteEdit, made.citation, made.note, made.segment, made.portion, made.variant, made.rendition, made.appearance));
    expect(await ids({ recordId: setId })).toEqual([made.mention, made.set]);
    expect(await ids({ recordId: setLineup.id })).toEqual([made.setLineup]);
    expect(await ids({ recordId: rowLineup.id })).toEqual([made.instrument, made.rowLineup]);
    expect(await ids({ recordId: bill.id })).toEqual([made.deleted, made.bill]);
    expect(await ids({ recordId: showId })).toEqual([made.show]);
  });

  it("filters by who made the change: you, an agent or the import", async () => {
    const one = async (user: CurrentUser) => save(user, [{ op: "update", type: "Segment", id: segmentId, rev: await rev("Segment", segmentId), fields: { summary: `By ${user.email}` } }]);
    const mine = await one(admin);
    const theirs = await one(agent);
    const imported = await one(importer);
    const history = (await showHistory(showId, admin.id, ALL))!;
    expect(history.entries.map((e) => [e.changesetId, e.author])).toEqual([
      [imported, "import"],
      [theirs, "agent"],
      [mine, "you"],
    ]);
    expect(await ids({ who: "you" })).toEqual([mine]);
    expect(await ids({ who: "agent" })).toEqual([theirs]);
    expect(await ids({ who: "import" })).toEqual([imported]);
    // Seen by another viewer, the admin's change is another admin's; an agent's change stays an agent's.
    expect((await showHistory(showId, agent.id, ALL))!.entries.map((e) => e.author)).toEqual(["import", "agent", "other"]);
  });

  it("lists an undo as a change of its own, which can itself be undone", async () => {
    const first = await save(admin, [{ op: "update", type: "Segment", id: segmentId, rev: await rev("Segment", segmentId), fields: { extent: "FRAGMENT" } }]);
    const undo = await undoAsAdmin(admin, first);
    expect(undo.status).toBe("undone");
    const undoId = (undo as { changesetId: number }).changesetId;
    const [newest, older] = (await showHistory(showId, admin.id, { ...ALL, recordId: segmentId }))!.entries;
    expect(newest).toMatchObject({ changesetId: undoId, applied: true, undoes: first, undoneBy: null });
    expect(older).toMatchObject({ changesetId: first, applied: false, undoneBy: undoId });
    expect((await undoAsAdmin(admin, undoId)).status).toBe("undone");
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).extent).toBe("FRAGMENT");
  });

  it("pages 20 at a time, in the same five queries with 55 changes as with 2", async () => {
    const counter = queryCounter();
    try {
      const made: number[] = [];
      const queriesFor = async () => {
        counter.reset();
        await showHistory(showId, admin.id, ALL, counter.client);
        return counter.count();
      };
      for (let i = 0; i < 2; i++) made.push(await save(admin, [{ op: "update", type: "Segment", id: segmentId, rev: await rev("Segment", segmentId), fields: { summary: `Take ${i}` } }]));
      const few = await queriesFor();
      for (let i = 2; i < 55; i++) {
        const lineup = i % 2 === 0;
        const person = (await db.person.create({ data: { id: await entity("PERSON"), key: `invented-${i}`, name: `Invented ${i}` } })).id;
        made.push(await save(admin, [lineup ? { op: "create", type: "LineupEntry", fields: { setId, personId: person } } : { op: "update", type: "Segment", id: segmentId, rev: await rev("Segment", segmentId), fields: { summary: `Take ${i}` } }]));
      }
      expect(await queriesFor()).toBe(few);
      expect(few).toBe(5);

      const newest = [...made].reverse();
      const first = (await showHistory(showId, admin.id, ALL))!;
      expect(first.total).toBe(55);
      expect(first.entries.map((e) => e.changesetId)).toEqual(newest.slice(0, 20));
      expect((await showHistory(showId, admin.id, { ...ALL, offset: 40 }))!.entries.map((e) => e.changesetId)).toEqual(newest.slice(40));
    } finally {
      await counter.client.$disconnect();
    }
  });

  it("is null for a show that does not exist", async () => {
    expect(await showHistory(999_999, admin.id, ALL)).toBeNull();
  });
});
