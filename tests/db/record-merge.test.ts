import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resolve } from "@/lib/data/addresses/resolve";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { referrersOf } from "@/lib/data/compound/referrers";
import { mergedRecordLine, mergeRecord, recordMergePlan, type RecordMergePlan } from "@/lib/data/records/merge-record";
import { UNIQUE_CLASH_WORDS } from "@/lib/data/wording/record-merge";
import { previewChanges } from "../support/agent-writes";
import { asAdmin, attach, ctx, db, helpers, own, richBand, richPerson, richPlace, richSource, richWork, roleId, setupRecordDelete, showWithRow, snapshot, type Helpers } from "../support/record-delete-fixtures";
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
      // Page text gives the keeper a page (HSA-633), so the old address has a page to point at.
      await db.entity.update({ where: { id }, data: { pageText: "About the keeper." } });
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
      await db.band.create({ data: { id, name: "Invented Keeper Band", slug: "invented-keeper-band", isHunterBand: true } });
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
    // A place reads by its main name (item 194): with no mark, its latest name.
    name: 'place "Invented Arena"',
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

/** Undo a change as the admin; the words of a refusal are the failure. */
const undone = async (changesetId: number) => {
  const result = await undoAsAdmin(ctx.admin, changesetId);
  if (result.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(result)}`);
};

const merged = async (plan: RecordMergePlan) => {
  const result = await mergeRecord({ type: plan.type, id: plan.id, rev: plan.rev, survivorId: plan.survivorId, evidence: own }, asAdmin);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
};

/** Two works that each have the motif passage "invented-refrain", and a version of the work that goes. */
async function twoMotifWorks() {
  const keeper = await KINDS[0].keeper();
  const loser = await entity("WORK");
  await db.work.create({ data: { id: loser, title: "Invented Second Song", slug: "invented-second-song", workKindId: await songWorkKind() } });
  const kept = await entity("PASSAGE");
  await db.passage.create({ data: { id: kept, workId: keeper, label: "refrain", kind: "MOTIF", motifKey: "invented-refrain" } });
  const copy = await entity("PASSAGE");
  await db.passage.create({ data: { id: copy, workId: loser, label: "refrain", kind: "MOTIF", motifKey: "invented-refrain" } });
  const version = await entity("VERSION");
  await db.version.create({ data: { id: version, workId: loser, name: "Invented second words" } });
  return { keeper, loser, kept, copy, version };
}

describe("a record's merge from its editor (HSA-403)", () => {
  for (const kind of KINDS) {
    it(`${kind.type}: the review lists what moves, everything moves in one change, the old address redirects, and one Undo puts both records back`, async () => {
      const h = await helpers();
      const id = await kind.build(h);
      const keeper = await kind.keeper();
      const before = await snapshot();
      const changesBefore = await db.changeset.count();

      const plan = await recordMergePlan(kind.type, id, keeper);
      expect(plan).toEqual({ type: kind.type, id, rev: expect.any(Number), name: kind.name, survivorId: keeper, survivorName: kind.keeperName, moves: kind.moves, twins: [], joins: [], names: kind.names, links: [], evidence: 0, addresses: [{ from: kind.from, to: kind.to }], refusal: null });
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

  it("refuses in plain words: Robert Hunter, a public and a private record, the record itself", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const hunter = await richPerson(h, "robert-hunter");
    expect((await recordMergePlan("Person", hunter, keeper))?.refusal).toContain("Robert Hunter cannot be merged into another person");
    // He can be the record that stays.
    expect((await recordMergePlan("Person", keeper, hunter))?.refusal).toBeNull();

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

  it("moves everything of a person: credits, lineup and vocal entries, bill rows, source creators, recordings as taper, and the one who delivered a segment", async () => {
    const h = await helpers();
    const id = await richPerson(h);
    const keeper = await KINDS[1].keeper();
    const role = await roleId();
    const credit = await entity("CREDIT");
    await db.credit.create({ data: { id: credit, workId: h.work, personId: id, roleId: role, kind: "AS_CREDITED" } });
    const band = await entity("BAND");
    await db.band.create({ data: { id: band, name: "Invented Side Band" } });
    const member = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id: member, bandId: band, personId: id, dateYear: 1980 } });
    const { showId, segment } = await showWithRow(h, { year: 1979, month: 3, day: 4 });
    const vocal = await entity("VOCAL_ENTRY");
    await db.vocalEntry.create({ data: { id: vocal, segmentId: segment, personId: id } });
    const bill = await entity("BILL_ENTRY");
    await db.billEntry.create({ data: { id: bill, showId, actPersonId: id, role: "OPENER", position: 1 } });
    const recording = await entity("RECORDING");
    await db.recording.create({ data: { id: recording, showId, taperId: id } });
    await db.segment.update({ where: { id: segment }, data: { deliveredById: id } });
    // The source already has a creator at position 1: the person's creator keeps its own place.
    await db.sourceCreator.create({ data: { sourceId: h.book, position: 1, name: "Invented Other Creator", creatorType: "author", personId: h.person } });
    await db.sourceCreator.create({ data: { sourceId: h.book, position: 2, name: "Invented Player", creatorType: "editor", personId: id } });
    const before = await snapshot();

    const plan = (await recordMergePlan("Person", id, keeper))!;
    expect(plan.refusal).toBeNull();
    for (const phrase of ["1 lineup entry", "1 vocal entry", "1 bill row", "1 recording", "1 credit", "1 creator", "1 row", "1 instrument"]) {
      // `1 row` is the segment that names the person as its deliverer.
      expect(plan.moves, phrase).toContain(phrase);
    }
    expect(plan.twins).toEqual([]);
    const changesetId = await merged(plan);
    expect(await pointingAt("Person", id)).toBe(0);
    expect(await db.credit.findUniqueOrThrow({ where: { id: credit } })).toMatchObject({ personId: keeper });
    expect(await db.lineupEntry.findUniqueOrThrow({ where: { id: member } })).toMatchObject({ personId: keeper });
    expect(await db.vocalEntry.findUniqueOrThrow({ where: { id: vocal } })).toMatchObject({ personId: keeper });
    expect(await db.billEntry.findUniqueOrThrow({ where: { id: bill } })).toMatchObject({ actPersonId: keeper });
    expect(await db.recording.findUniqueOrThrow({ where: { id: recording } })).toMatchObject({ taperId: keeper });
    expect(await db.segment.findUniqueOrThrow({ where: { id: segment } })).toMatchObject({ deliveredById: keeper });
    expect((await db.sourceCreator.findMany({ where: { sourceId: h.book }, orderBy: { position: "asc" } })).map((c) => [c.position, c.personId])).toEqual([[1, h.person], [2, keeper]]);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("moves everything of a band: its show, its set and its bill row", async () => {
    const h = await helpers();
    const id = await richBand(h);
    const keeper = await KINDS[2].keeper();
    const { showId, setId } = await showWithRow(h, { year: 1981, month: 6, day: 7 });
    await db.show.update({ where: { id: showId }, data: { bandId: id } });
    await db.set.update({ where: { id: setId }, data: { bandId: id } });
    const bill = await entity("BILL_ENTRY");
    await db.billEntry.create({ data: { id: bill, showId, actBandId: id, role: "HEADLINER", position: 1 } });
    const before = await snapshot();

    const plan = (await recordMergePlan("Band", id, keeper))!;
    expect(plan.refusal).toBeNull();
    for (const phrase of ["1 show", "1 set", "1 bill row", "1 lineup entry", "1 period"]) expect(plan.moves, phrase).toContain(phrase);
    const changesetId = await merged(plan);
    expect(await pointingAt("Band", id)).toBe(0);
    expect(await db.show.findUniqueOrThrow({ where: { id: showId } })).toMatchObject({ bandId: keeper });
    expect(await db.set.findUniqueOrThrow({ where: { id: setId } })).toMatchObject({ bandId: keeper });
    expect(await db.billEntry.findUniqueOrThrow({ where: { id: bill } })).toMatchObject({ actBandId: keeper });
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("puts a suite's links after the survivor's own: a part at the same position no longer clashes", async () => {
    const h = await helpers();
    const keeper = await KINDS[0].keeper();
    const loser = await entity("WORK");
    await db.work.create({ data: { id: loser, title: "Invented Second Suite", slug: "invented-second-suite", workKindId: await songWorkKind() } });
    const partA = await entity("WORK");
    await db.work.create({ data: { id: partA, title: "Invented Part A", workKindId: await songWorkKind() } });
    const partB = await entity("WORK");
    await db.work.create({ data: { id: partB, title: "Invented Part B", workKindId: await songWorkKind() } });
    const kept = await entity("SUITE_PART");
    await db.suitePart.create({ data: { id: kept, suiteWorkId: keeper, partWorkId: partA, position: 1 } });
    const moved = await entity("SUITE_PART");
    await db.suitePart.create({ data: { id: moved, suiteWorkId: loser, partWorkId: partB, position: 1 } });
    const before = await snapshot();

    const plan = (await recordMergePlan("Work", loser, keeper))!;
    expect(plan.refusal).toBeNull();
    expect(plan.moves).toContain("1 suite link");
    const changesetId = await merged(plan);
    expect((await db.suitePart.findMany({ where: { suiteWorkId: keeper }, orderBy: { position: "asc" } })).map((p) => [p.position, p.partWorkId])).toEqual([[1, partA], [2, partB]]);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
    expect(h.work).toBeGreaterThan(0);
  });

  it("treats two passages with the same motif key as twins: the survivor's stays, what used the other points at it", async () => {
    const h = await helpers();
    const { keeper, loser, kept, copy, version } = await twoMotifWorks();
    const place = await entity("VERSION_PASSAGE");
    await db.versionPassage.create({ data: { id: place, versionId: version, position: 1, passageId: copy, wording: "Invented line" } });
    await attach(copy, h, "copy");
    const before = await snapshot();

    const plan = (await recordMergePlan("Work", loser, keeper))!;
    expect(plan.refusal).toBeNull();
    expect(plan.twins).toContain("1 passage");
    const changesetId = await merged(plan);
    expect(await db.passage.count({ where: { id: copy } })).toBe(0);
    expect(await db.versionPassage.findUniqueOrThrow({ where: { id: place } })).toMatchObject({ passageId: kept });
    // The copy's citation, note and outside ID moved to the passage that stays.
    expect(await db.citation.count({ where: { entityId: kept } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { entityId: kept } })).toBe(1);
    expect(await db.externalId.count({ where: { entityId: kept } })).toBe(1);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses in words, never an error, a clash on a unique value that only the trial finds", async () => {
    const h = await helpers();
    const { keeper, loser, kept, copy, version } = await twoMotifWorks();
    const variant = await entity("VARIANT");
    await db.variant.create({ data: { id: variant, versionId: version, name: "Invented variant" } });
    // The variant changes both refrains: once the copy goes, the two rows would be the same row.
    for (const passageId of [kept, copy]) await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: variant, passageId, change: "CHANGED", wording: "Invented other line" } });
    expect(h.person).toBeGreaterThan(0);
    const before = await snapshot();

    const plan = (await recordMergePlan("Work", loser, keeper))!;
    expect(plan.refusal).toBe(UNIQUE_CLASH_WORDS);
    expect(await snapshot()).toEqual(before);
    // Were the save to run anyway, it stops on the same clash, in the same plain words, and writes nothing.
    expect(await mergeRecord({ type: "Work", id: loser, rev: plan.rev, survivorId: keeper, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [UNIQUE_CLASH_WORDS] });
    expect(await snapshot()).toEqual(before);
  });

  it("drops an identical credit, usual singer, link between a source and a work, and citation, and moves what hangs from it", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const loser = await richPerson(h);
    const role = await roleId();
    const otherRole = (await db.creditRole.findMany({ orderBy: { id: "asc" } }))[1]?.id ?? (await db.creditRole.create({ data: { name: "Invented other role" } })).id;
    // The same credit twice, and a credit that differs in its role.
    const mine = await entity("CREDIT");
    await db.credit.create({ data: { id: mine, workId: h.work, personId: keeper, roleId: role, kind: "AS_CREDITED" } });
    const copy = await entity("CREDIT");
    await db.credit.create({ data: { id: copy, workId: h.work, personId: loser, roleId: role, kind: "AS_CREDITED" } });
    await attach(copy, h, "credit-copy");
    const other = await entity("CREDIT");
    await db.credit.create({ data: { id: other, workId: h.work, personId: loser, roleId: otherRole, kind: "AS_CREDITED" } });
    // The same usual singer twice.
    for (const personId of [keeper, loser]) await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: h.work, personId } });
    // The same citation of the two people.
    for (const entityId of [keeper, loser]) await db.citation.create({ data: { entityId, sourceId: h.book, place: "p. 9" } });
    const before = await snapshot();

    const plan = (await recordMergePlan("Person", loser, keeper))!;
    expect(plan.refusal).toBeNull();
    expect(plan.twins).toEqual(expect.arrayContaining(["1 credit", "1 usual singer", "1 citation"]));
    expect(plan.moves).toContain("1 credit");
    const changesetId = await merged(plan);
    expect(await db.credit.count({ where: { workId: h.work, personId: keeper, roleId: role } })).toBe(1);
    expect(await db.credit.count({ where: { workId: h.work, personId: keeper, roleId: otherRole } })).toBe(1);
    expect(await db.workSinger.count({ where: { workId: h.work, personId: keeper } })).toBe(1);
    expect(await db.citation.count({ where: { entityId: keeper, place: "p. 9" } })).toBe(1);
    // What hung from the credit that went hangs from the credit that stays.
    expect(await db.citation.count({ where: { entityId: mine, place: "p. credit-copy" } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { entityId: mine } })).toBe(1);
    expect(await db.externalId.count({ where: { entityId: mine } })).toBe(1);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("drops an identical lineup entry and keeps one of another period", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const loser = await richPerson(h);
    const band = await entity("BAND");
    await db.band.create({ data: { id: band, name: "Invented Trio" } });
    const instruments = await db.instrument.findMany({ orderBy: { id: "asc" }, take: 2 });
    const lineup = async (personId: number, instrumentId: number, year: number) => {
      const id = await entity("LINEUP_ENTRY");
      await db.lineupEntry.create({ data: { id, bandId: band, personId, dateYear: year } });
      await db.lineupInstrument.create({ data: { lineupEntryId: id, instrumentId } });
      return id;
    };
    await lineup(keeper, instruments[0].id, 1970);
    const copy = await lineup(loser, instruments[0].id, 1970);
    const differs = await lineup(loser, instruments[1].id, 1975);
    const before = await snapshot();

    const plan = (await recordMergePlan("Person", loser, keeper))!;
    expect(plan.twins).toContain("1 lineup entry");
    const changesetId = await merged(plan);
    expect(await db.lineupEntry.count({ where: { id: copy } })).toBe(0);
    expect(await db.lineupEntry.findUniqueOrThrow({ where: { id: differs } })).toMatchObject({ personId: keeper });
    expect(await db.lineupEntry.count({ where: { bandId: band, personId: keeper } })).toBe(2);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("drops an identical link between a source and a work", async () => {
    const h = await helpers();
    const keeper = await KINDS[0].keeper();
    const loser = await entity("WORK");
    await db.work.create({ data: { id: loser, title: "Invented Second Song", slug: "invented-second-song", workKindId: await songWorkKind() } });
    for (const workId of [keeper, loser]) await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: h.book, workId, place: "track 4" } });
    const before = await snapshot();
    const plan = (await recordMergePlan("Work", loser, keeper))!;
    expect(plan.twins).toContain("1 link between a source and a work");
    const changesetId = await merged(plan);
    expect(await db.sourceWork.count({ where: { sourceId: h.book, workId: keeper } })).toBe(1);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("drops the link that would make a work a part of itself, and says so", async () => {
    const keeper = await KINDS[0].keeper();
    const part = await entity("WORK");
    await db.work.create({ data: { id: part, title: "Invented Part", slug: "invented-part", workKindId: await songWorkKind() } });
    const link = await entity("SUITE_PART");
    await db.suitePart.create({ data: { id: link, suiteWorkId: keeper, partWorkId: part, position: 1 } });
    const before = await snapshot();

    const plan = (await recordMergePlan("Work", part, keeper))!;
    expect(plan.refusal).toBeNull();
    expect(plan.links).toEqual(['the link between "Invented Keeper Song" and its part "Invented Part" goes']);
    expect(plan.twins).toEqual([]);
    const changesetId = await merged(plan);
    expect(await db.suitePart.count()).toBe(0);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("keeps a repeated part: merging a part into another part of the same suite leaves both links", async () => {
    await helpers();
    const suite = await KINDS[0].keeper();
    const mk = async (title: string) => {
      const id = await entity("WORK");
      await db.work.create({ data: { id, title, slug: title.toLowerCase().replaceAll(" ", "-"), workKindId: await songWorkKind() } });
      return id;
    };
    const [p, q, again] = [await mk("Invented Part P"), await mk("Invented Part Q"), await mk("Invented Part P again")];
    for (const [position, partWorkId] of [[1, p], [2, q], [3, again]]) await db.suitePart.create({ data: { id: await entity("SUITE_PART"), suiteWorkId: suite, partWorkId, position } });
    const before = await snapshot();

    const plan = (await recordMergePlan("Work", again, p))!;
    expect(plan.refusal).toBeNull();
    expect(plan.moves).toContain("1 suite link");
    expect(plan.twins).toEqual([]);
    const changesetId = await merged(plan);
    expect((await db.suitePart.findMany({ where: { suiteWorkId: suite }, orderBy: { position: "asc" } })).map((link) => [link.position, link.partWorkId])).toEqual([[1, p], [2, q], [3, p]]);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("joins two lineup entries of one show for the same person: the kept one takes the instruments, the singing and what hangs from the copy", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const loser = await richPerson(h);
    const { showId } = await showWithRow(h, { year: 1982, month: 3, day: 4 });
    const instruments = await db.instrument.findMany({ orderBy: { id: "asc" }, take: 3 });
    const entry = async (personId: number, instrumentIds: number[], sings: boolean) => {
      const id = await entity("LINEUP_ENTRY");
      await db.lineupEntry.create({ data: { id, showId, personId, sings } });
      for (const instrumentId of instrumentIds) await db.lineupInstrument.create({ data: { lineupEntryId: id, instrumentId } });
      return id;
    };
    const kept = await entry(keeper, [instruments[0].id, instruments[1].id], false);
    const copy = await entry(loser, [instruments[1].id, instruments[2].id], true);
    await attach(copy, h, "lineup-copy");
    const before = await snapshot();

    const plan = (await recordMergePlan("Person", loser, keeper))!;
    expect(plan.refusal).toBeNull();
    expect(plan.joins).toEqual([expect.stringMatching(/^1 lineup entry is joined with the kept one, which now also has .+ and vocals$/)]);
    expect(plan.twins).not.toContain("1 lineup entry");
    expect(plan.moves).not.toContain("1 lineup entry");
    const changesetId = await merged(plan);
    expect(await db.lineupEntry.count({ where: { id: copy } })).toBe(0);
    expect(await db.lineupEntry.count({ where: { showId, personId: keeper } })).toBe(1);
    expect(await db.lineupEntry.findUniqueOrThrow({ where: { id: kept } })).toMatchObject({ sings: true });
    expect((await db.lineupInstrument.findMany({ where: { lineupEntryId: kept } })).map((row) => row.instrumentId).sort()).toEqual(instruments.map((row) => row.id).sort());
    expect(await db.citation.count({ where: { entityId: kept, place: "p. lineup-copy" } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { entityId: kept } })).toBe(1);
    expect(await db.externalId.count({ where: { entityId: kept } })).toBe(1);
    await undone(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("keeps two lineup entries of one person when their certainty differs", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const loser = await richPerson(h);
    const { showId } = await showWithRow(h, { year: 1983, month: 4, day: 5 });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: keeper } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: loser, certainty: "POSSIBLE" } });
    const plan = (await recordMergePlan("Person", loser, keeper))!;
    expect(plan.joins).toEqual([]);
    await merged(plan);
    expect(await db.lineupEntry.count({ where: { showId, personId: keeper } })).toBe(2);
  });

  it("a redo after the evidence changed its status works: only the evidence columns are compared", async () => {
    const h = await helpers();
    const id = await KINDS[1].build(h);
    const keeper = await KINDS[1].keeper();
    const evidence = await db.changeset.create({ data: { userId: ctx.admin.id, path: "ADMIN", status: "APPLIED", appliedAt: new Date(), contributorId: id, summary: "Invented change" } });
    const plan = (await recordMergePlan("Person", id, keeper))!;
    const mergeId = await merged(plan);
    const undo = await undoAsAdmin(ctx.admin, mergeId);
    if (undo.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(undo)}`);
    expect((await db.changeset.findUniqueOrThrow({ where: { id: evidence.id } })).contributorId).toBe(id);
    // The saved change is undone later: its status is not the merge's to keep.
    await db.changeset.update({ where: { id: evidence.id }, data: { status: "UNDONE", undoneAt: new Date() } });
    const redo = await undoAsAdmin(ctx.admin, undo.changesetId);
    if (redo.status !== "undone") throw new Error(`redo refused: ${JSON.stringify(redo)}`);
    expect((await db.changeset.findUniqueOrThrow({ where: { id: evidence.id } })).contributorId).toBe(keeper);
  });

  it("words the evidence in a change summary as the review does, never as a changeset that changed", async () => {
    const h = await helpers();
    const id = await KINDS[1].build(h);
    const keeper = await KINDS[1].keeper();
    await db.changeset.create({ data: { userId: ctx.admin.id, path: "ADMIN", status: "APPLIED", appliedAt: new Date(), contributorId: id, summary: "Invented change" } });
    const mergeId = await merged((await recordMergePlan("Person", id, keeper))!);
    const { summary } = await db.changeset.findUniqueOrThrow({ where: { id: mergeId } });
    expect(summary).toContain("1 saved change now names the person");
    expect(summary).toContain("as its evidence");
    expect(summary).not.toMatch(/changeset/i);
  });

  for (const kind of [{ type: "Person", column: "contributorId", keeper: 1 }, { type: "Source", column: "sourceId", keeper: 4 }] as const) {
    it(`${kind.type}: the changes that name the record that goes as their evidence name the one that stays, and one Undo points them back`, async () => {
      const h = await helpers();
      const id = await KINDS[kind.keeper].build(h);
      const keeper = await KINDS[kind.keeper].keeper();
      const evidence = await db.changeset.create({ data: { userId: ctx.admin.id, path: "ADMIN", status: "APPLIED", appliedAt: new Date(), [kind.column]: id, summary: "Invented change" } });
      const later = await db.changeset.create({ data: { userId: ctx.admin.id, path: "ADMIN", status: "APPLIED", appliedAt: new Date(), [kind.column]: id, summary: "Invented later change" } });

      const plan = (await recordMergePlan(kind.type, id, keeper))!;
      expect(plan.refusal).toBeNull();
      expect(plan.evidence).toBe(2);
      // The evidence is history, not a part of the record: it is not in the list of what moves.
      expect(plan.moves.join()).not.toContain("change");
      const changesetId = await merged(plan);
      const column = kind.column;
      expect((await db.changeset.findUniqueOrThrow({ where: { id: evidence.id } }))[column]).toBe(keeper);
      expect((await db.changeset.findUniqueOrThrow({ where: { id: later.id } }))[column]).toBe(keeper);
      // The merge's own change names its own evidence, and the record that went is gone.
      expect(await db.changeset.count({ where: { [column]: id } })).toBe(0);
      await undone(changesetId);
      expect((await db.changeset.findUniqueOrThrow({ where: { id: evidence.id } }))[column]).toBe(id);
      expect((await db.changeset.findUniqueOrThrow({ where: { id: later.id } }))[column]).toBe(id);
    });
  }

  it("Source: a merge moves the via link of a citation (item 201), drops a via that would be its own source, and one Undo puts both back", async () => {
    const source = async (key: string) => {
      const id = await entity("SOURCE");
      await db.source.create({ data: { id, key, title: `Invented ${key}`, slug: key } });
      return id;
    };
    const [loser, keeper, book, cited] = [await source("via-loser"), await source("via-keeper"), await source("via-book"), await source("via-cited")];
    const viaMoves = await db.citation.create({ data: { entityId: cited, sourceId: book, viaSourceId: loser } });
    const viaOnKeeper = await db.citation.create({ data: { entityId: cited, sourceId: keeper, viaSourceId: loser, place: "p. 2" } });
    const sourceOnKeeper = await db.citation.create({ data: { entityId: cited, sourceId: loser, viaSourceId: keeper, place: "p. 3" } });

    const plan = (await recordMergePlan("Source", loser, keeper))!;
    expect(plan.refusal).toBeNull();
    const changesetId = await merged(plan);
    const read = (id: number) => db.citation.findUniqueOrThrow({ where: { id }, select: { sourceId: true, viaSourceId: true } });
    expect(await read(viaMoves.id)).toEqual({ sourceId: book, viaSourceId: keeper });
    expect(await read(viaOnKeeper.id)).toEqual({ sourceId: keeper, viaSourceId: null });
    expect(await read(sourceOnKeeper.id)).toEqual({ sourceId: keeper, viaSourceId: null });
    expect(await pointingAt("Source", loser)).toBe(0);

    await undone(changesetId);
    expect(await read(viaMoves.id)).toEqual({ sourceId: book, viaSourceId: loser });
    expect(await read(viaOnKeeper.id)).toEqual({ sourceId: keeper, viaSourceId: loser });
    expect(await read(sourceOnKeeper.id)).toEqual({ sourceId: loser, viaSourceId: keeper });
  });

  it("two duplicates that both saved changes name as evidence can be merged", async () => {
    const h = await helpers();
    const keeper = await KINDS[1].keeper();
    const loser = await richPerson(h);
    for (const contributorId of [keeper, loser]) await db.changeset.create({ data: { userId: ctx.admin.id, path: "ADMIN", status: "APPLIED", appliedAt: new Date(), contributorId, summary: "Invented change" } });
    const plan = (await recordMergePlan("Person", loser, keeper))!;
    expect(plan.refusal).toBeNull();
    expect(plan.evidence).toBe(1);
    await merged(plan);
    expect(await db.changeset.count({ where: { contributorId: keeper } })).toBe(2);
  });
});
