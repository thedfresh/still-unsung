import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resolve } from "@/lib/data/addresses/resolve";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { referrersOf } from "@/lib/data/compound/referrers";
import { mergedRecordLine, mergeRecord, recordMergePlan, type RecordMergePlan } from "@/lib/data/records/merge-record";
import { previewChanges } from "../support/agent-writes";
import { asAdmin, ctx, db, helpers, own, richBand, richPerson, richPlace, richSource, richWork, setupRecordDelete, showWithRow, snapshot, type Helpers } from "../support/record-delete-fixtures";
import { addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-403: a work, person, band, place or source is merged into another of its kind from its
// editor: a review of what moves, then one change through the shared merge, with one Undo. The
// rich records of the delete tests are the records that go. Invented data only.

beforeEach(setupRecordDelete);
afterAll(async () => {
  await db.$disconnect();
});

interface Kind {
  type: string;
  /** The record that goes, with everything attached; a show or a row uses it where the kind has one. */
  build: (h: Helpers) => Promise<number>;
  /** The record that stays: a plain one with a page address. */
  keeper: () => Promise<number>;
  name: string;
  keeperName: string;
  moves: string[];
  /** The names the record that stays takes as other names. */
  names: string[];
  /** The address of the record that goes, and the path it now sends readers to. */
  from: string;
  to: string;
  /** True when the kind has a public page, so the old address answers with a redirect. */
  hasPage: boolean;
}

/** A work a row of a show plays: the row moves too. */
async function playedWork(h: Helpers) {
  const id = await richWork(h);
  const { segment } = await showWithRow(h, { year: 1977, month: 5, day: 8 });
  await db.segment.update({ where: { id: segment }, data: { workId: id } });
  return id;
}

/** A place a show took place at, under its first name: the show and the name move together. */
async function placeWithShow(h: Helpers) {
  const id = await richPlace(h);
  const first = await db.placeName.findFirstOrThrow({ where: { placeId: id }, orderBy: { position: "asc" } });
  const show = await addShow({ slug: "invented-1978-01-22", year: 1978, month: 1, day: 22, placeId: id });
  await db.show.update({ where: { id: show }, data: { placeNameId: first.id } });
  return id;
}

const KINDS: Kind[] = [
  {
    type: "Work",
    build: playedWork,
    keeper: async () => {
      const id = await entity("WORK");
      await db.work.create({ data: { id, title: "Invented Keeper Song", slug: "invented-keeper-song", workKindId: await songWorkKind() } });
      return id;
    },
    name: 'work "Invented Song"',
    keeperName: 'work "Invented Keeper Song"',
    moves: ["1 row", "1 passage", "2 versions", "1 usual singer", "1 credit", "1 suite link", "1 link between a source and a work", "1 citation", "1 mention", "1 outside ID", "1 note"],
    names: ["Invented Song"],
    from: "/songs/invented-song",
    to: "/songs/invented-keeper-song",
    hasPage: true,
  },
  {
    type: "Person",
    build: (h) => richPerson(h),
    keeper: async () => {
      const id = await entity("PERSON");
      await db.person.create({ data: { id, name: "Invented Keeper", key: "invented-keeper", slug: "invented-keeper" } });
      return id;
    },
    name: 'person "Invented Player"',
    keeperName: 'person "Invented Keeper"',
    moves: ["1 instrument", "1 citation", "1 mention", "1 outside ID", "1 note"],
    names: ["Invented Player"],
    from: "/people/invented-player",
    to: "/people/invented-keeper",
    hasPage: true,
  },
  {
    type: "Band",
    build: richBand,
    keeper: async () => {
      const id = await entity("BAND");
      await db.band.create({ data: { id, name: "Invented Keeper Band", slug: "invented-keeper-band" } });
      return id;
    },
    name: 'band "Invented Band"',
    keeperName: 'band "Invented Keeper Band"',
    moves: ["1 lineup entry", "1 period", "1 citation", "1 outside ID", "1 note"],
    names: [],
    from: "/bands/invented-band",
    to: "/bands/invented-keeper-band",
    hasPage: true,
  },
  {
    type: "Place",
    build: placeWithShow,
    keeper: async () => {
      const id = await entity("PLACE");
      await db.place.create({ data: { id, slug: "invented-keeper-hall" } });
      await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name: "Invented Keeper Hall", position: 1 } });
      return id;
    },
    name: 'place "Invented Hall"',
    keeperName: 'place "Invented Keeper Hall"',
    moves: ["1 show", "2 names", "1 citation", "1 outside ID", "1 note"],
    names: [],
    from: "/places/invented-hall",
    to: "/places/invented-keeper-hall",
    hasPage: true,
  },
  {
    type: "Source",
    build: richSource,
    keeper: async () => {
      const id = await entity("SOURCE");
      await db.source.create({ data: { id, key: "invented-keeper-list", title: "Invented Keeper List", slug: "invented-keeper-list" } });
      return id;
    },
    name: 'source "Invented Tape List"',
    keeperName: 'source "Invented Keeper List"',
    moves: ["1 link between a source and a work", "1 creator", "1 citation", "1 outside ID", "1 note"],
    names: ["Invented Tape List"],
    from: "/sources/invented-tape-list",
    to: "/sources/invented-keeper-list",
    hasPage: false,
  },
];

/** How many rows of any table still point at a record. */
async function pointingAt(type: string, id: number): Promise<number> {
  let n = 0;
  for (const [model, fields] of referrersOf(type)) n += await delegateOf(db as unknown as Tx, model).count({ where: { OR: fields.map((field) => ({ [field]: id })) } });
  return n;
}

const merged = async (plan: RecordMergePlan) => {
  const result = await mergeRecord({ type: plan.type, id: plan.id, rev: plan.rev, survivorId: plan.survivorId, evidence: own }, asAdmin);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
};

describe("a record's merge from its editor (HSA-403)", () => {
  for (const kind of KINDS) {
    it(`${kind.type}: the review lists what moves, everything moves in one change, the old address redirects, and one Undo puts both records back`, async () => {
      const h = await helpers();
      const id = await kind.build(h);
      const keeper = await kind.keeper();
      const before = await snapshot();
      const changesBefore = await db.changeset.count();

      const plan = await recordMergePlan(kind.type, id, keeper);
      expect(plan).toEqual({ type: kind.type, id, rev: expect.any(Number), name: kind.name, survivorId: keeper, survivorName: kind.keeperName, moves: kind.moves, twins: [], names: kind.names, addresses: [{ from: kind.from, to: kind.to }], refusal: null });
      // The review is a trial: nothing was written.
      expect(await snapshot()).toEqual(before);
      expect(await db.changeset.count()).toBe(changesBefore);

      const changesetId = await merged(plan!);
      expect(await db.changeset.count()).toBe(changesBefore + 1);
      expect(await db.entity.count({ where: { id } })).toBe(0);
      expect(await pointingAt(kind.type, id)).toBe(0);
      const kept = (await delegateOf(db as unknown as Tx, kind.type).findUnique({ where: { id: keeper } })) as { otherNames?: string[] };
      expect(kept.otherNames ?? []).toEqual(kind.names);
      // The old address points at the record that stays, so a reader makes one hop.
      expect((await db.address.findUniqueOrThrow({ where: { path: kind.from } })).entityId).toBe(keeper);
      if (kind.hasPage) expect(await resolve(kind.from)).toEqual({ type: "redirect", status: 301, to: kind.to });
      expect(await mergedRecordLine(kind.type, keeper, changesetId)).toEqual({ changesetId, name: kind.name, undone: false });
      // The line reads only on the record that stayed.
      expect(await mergedRecordLine(kind.type, h.work, changesetId)).toBeNull();

      const undone = await undoAsAdmin(ctx.admin, changesetId);
      if (undone.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(undone)}`);
      expect(await snapshot()).toEqual(before);
      expect((await mergedRecordLine(kind.type, keeper, changesetId))?.undone).toBe(true);
    });
  }

  it("names what goes because the record that stays already has the same", async () => {
    const h = await helpers();
    const id = await richPerson(h);
    const keeper = await KINDS[1].keeper();
    const system = (await db.linkSystem.findFirstOrThrow()).id;
    await db.externalId.create({ data: { entityId: keeper, linkSystemId: system, value: "invented-person" } });
    await db.personInstrument.create({ data: { personId: keeper, instrumentId: (await db.instrument.findFirstOrThrow()).id } });
    const plan = (await recordMergePlan("Person", id, keeper))!;
    expect(plan.moves).toEqual(["1 citation", "1 mention", "1 note"]);
    expect(plan.twins).toEqual(["1 instrument", "1 outside ID"]);
    await merged(plan);
    expect(await db.externalId.count({ where: { entityId: keeper } })).toBe(1);
  });

  it("refuses in plain words: Robert Hunter, the evidence of a saved change, a public and a private record, the record itself", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const hunter = await richPerson(h, "robert-hunter");
    expect((await recordMergePlan("Person", hunter, keeper))?.refusal).toContain("Robert Hunter cannot be merged into another person");
    // He can be the record that stays.
    expect((await recordMergePlan("Person", keeper, hunter))?.refusal).toBeNull();

    const evidence = await db.changeset.create({ data: { userId: ctx.admin.id, path: "ADMIN", status: "APPLIED", contributorId: keeper, summary: "Invented change" } });
    const refused = (await recordMergePlan("Person", keeper, hunter))!;
    expect(refused.refusal).toBe('The person "Invented Keeper" cannot be merged away: 1 saved change names it as evidence, and the change history is never edited. Keep it instead: open the other record and merge that one into it.');
    // The save refuses in the same words, and nothing changes.
    const saved = await mergeRecord({ type: "Person", id: keeper, rev: refused.rev, survivorId: hunter, evidence: own }, asAdmin);
    expect(saved).toEqual({ status: "blocked", messages: [refused.refusal] });
    await db.changeset.delete({ where: { id: evidence.id } });

    await db.entity.update({ where: { id: keeper }, data: { isPublic: false } });
    expect((await recordMergePlan("Person", keeper, hunter))?.refusal).toContain("public and the other is private");
    expect((await recordMergePlan("Person", keeper, keeper))?.refusal).toContain("itself");
    expect(await db.person.count({ where: { id: { in: [hunter, keeper] } } })).toBe(2);
  });

  it("stays an admin action: the agent's merge is refused", async () => {
    const h = await helpers();
    const id = await richPerson(h);
    const keeper = await KINDS[1].keeper();
    const row = await db.person.findUniqueOrThrow({ where: { id } });
    await expect(previewChanges(ctx.agentId, { evidence: own, edits: [{ op: "delete", type: "Person", id, rev: row.rev, mergeInto: keeper }] })).rejects.toMatchObject({ message: expect.stringContaining("no merge through the MCP tools") });
    expect(await db.person.count({ where: { id } })).toBe(1);
  });
});
