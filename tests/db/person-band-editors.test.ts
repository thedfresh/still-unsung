import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { buildBandEdits } from "@/lib/bands/band-edits";
import type { BandDraft, MemberRow } from "@/lib/bands/edit-types";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getBandEditData } from "@/lib/data/bands/edit";
import { getPersonEditData } from "@/lib/data/people/edit";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { HUNTER_KEY } from "@/lib/people/hunter";
import type { PersonDraft } from "@/lib/people/edit-types";
import { buildPersonEdits } from "@/lib/people/person-edits";
import { NO_DATE, type BuiltEdits } from "@/lib/records/edit-values";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";

const db = getPrisma();
let admin: CurrentUser;
let personId: number;
let hunterId: number;
let bandId: number;
let guitarId: number;
let bassId: number;

const asUser = (user: CurrentUser) => async (roles: readonly Role[]) => {
  if (!roles.includes(user.role)) throw new AppError("forbidden");
  return user;
};

async function makePerson(name: string, key: string) {
  const entity = await db.entity.create({ data: { kind: "PERSON" } });
  await db.person.create({ data: { id: entity.id, name, key } });
  return entity.id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin } = await seedAdminSegment(db));
  personId = await makePerson("Test Writer", "test-writer");
  hunterId = await makePerson("Robert Hunter", HUNTER_KEY);
  const band = await db.entity.create({ data: { kind: "BAND" } });
  bandId = band.id;
  await db.band.create({ data: { id: bandId, name: "Test Band" } });
  const instruments = await db.instrument.findMany({ orderBy: { id: "asc" }, take: 2 });
  [guitarId, bassId] = instruments.map((i) => i.id);
});
afterAll(async () => {
  await db.$disconnect();
});

const save = (built: BuiltEdits) => saveAdminChanges({ edits: built.edits, evidence: { ownKnowledge: true } }, asUser(admin));

async function savePerson(id: number, change: (draft: PersonDraft) => void) {
  const data = (await getPersonEditData(id))!;
  const draft: PersonDraft = structuredClone(data.draft);
  change(draft);
  const built = buildPersonEdits(id, data.rev, data.draft, draft);
  expect(built.problems).toEqual([]);
  return save(built);
}

async function saveBand(change: (draft: BandDraft) => void) {
  const data = (await getBandEditData(bandId))!;
  const draft: BandDraft = structuredClone(data.draft);
  change(draft);
  const built = buildBandEdits(bandId, data.rev, data.draft, draft, { shows: data.shows, hunterId: data.hunterId });
  expect(built.problems).toEqual([]);
  const result = await save(built);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
}

describe("the person editor", () => {
  it("saves every field of a person in one change, reads it back the same, and undoes it as one", async () => {
    const result = await savePerson(personId, (draft) => {
      draft.fields = { ...draft.fields, name: "Test Writer Jr.", firstName: "Test", lastName: "Writer", email: "writer@example.test", pageText: "A writer.", publicMark: false };
      draft.otherNames = ["T. Writer", "Tex"];
      draft.instruments = [{ instrumentId: guitarId, id: null }];
      draft.notes = [{ key: "n-new", noteId: null, noteRev: 0, removed: false, attachmentId: null, body: "Check the tape.", publicMark: false, elsewhere: [] }];
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPersonEditData(personId))!;
    expect(back.draft.fields).toMatchObject({ name: "Test Writer Jr.", firstName: "Test", email: "writer@example.test", pageText: "A writer.", publicMark: false });
    expect(back.draft.otherNames).toEqual(["T. Writer", "Tex"]);
    expect(back.draft.instruments.map((i) => i.instrumentId)).toEqual([guitarId]);
    expect(back.draft.notes[0].body).toBe("Check the tape.");
    expect(back.changes[0].changesetId).toBe(result.changesetId);
    expect(await db.changeset.count()).toBe(1);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    const undone = (await getPersonEditData(personId))!;
    expect(undone.draft.fields).toMatchObject({ name: "Test Writer", email: "", pageText: "", publicMark: true });
    expect(undone.draft.otherNames).toEqual([]);
    expect(undone.draft.instruments).toEqual([]);
    expect(undone.draft.notes).toEqual([]);
  });

  it("refuses to change Robert Hunter's key, and to give his key to another person", async () => {
    await expect(savePerson(hunterId, (draft) => (draft.fields.key = "bob-hunter"))).rejects.toThrow(/cannot change or move/);
    await expect(savePerson(personId, (draft) => (draft.fields.key = HUNTER_KEY))).rejects.toThrow(/cannot change or move/);
    expect((await db.person.findUniqueOrThrow({ where: { id: hunterId } })).key).toBe(HUNTER_KEY);
    expect((await getPersonEditData(hunterId))!.isHunter).toBe(true);
    // Hunter's other fields still save, and the key stays.
    const result = await savePerson(hunterId, (draft) => (draft.fields.firstName = "Robert"));
    expect(result.status).toBe("saved");
  });

  it("returns both versions when the person changed since the form opened", async () => {
    const data = (await getPersonEditData(personId))!;
    const draft: PersonDraft = structuredClone(data.draft);
    draft.fields.name = "Mine";
    const built = buildPersonEdits(personId, data.rev, data.draft, draft);
    await savePerson(personId, (d) => (d.fields.name = "Theirs"));
    expect((await save(built)).status).toBe("conflict");
    expect((await db.person.findUniqueOrThrow({ where: { id: personId } })).name).toBe("Theirs");
  });
});

describe("the band editor", () => {
  it("saves the band, its members with dates, certainty and instruments in one change, and undoes it as one", async () => {
    const changeId = await saveBand((draft) => {
      draft.fields = { ...draft.fields, displayName: "The Test Band", isHunterBand: false, pageText: "A band.", publicMark: false };
      draft.members = [
        {
          key: "member-new-1",
          id: null,
          rev: 1,
          removed: false,
          personId,
          personLabel: "Test Writer",
          date: { ...NO_DATE, year: "1970", endYear: "1972", certainty: "PROBABLE" },
          certainty: "POSSIBLE",
          sings: true,
          instruments: [{ instrumentId: guitarId, id: null }],
          citations: [],
        },
      ];
    });
    const back = (await getBandEditData(bandId))!;
    expect(back.draft.fields).toMatchObject({ displayName: "The Test Band", isHunterBand: false, pageText: "A band.", publicMark: false });
    expect(back.draft.members).toHaveLength(1);
    expect(back.draft.members[0]).toMatchObject({ personId, certainty: "POSSIBLE", sings: true, instruments: [{ instrumentId: guitarId }] });
    expect(back.draft.members[0].date).toMatchObject({ year: "1970", endYear: "1972", certainty: "PROBABLE" });
    expect(await db.changeset.count({ where: { id: changeId } })).toBe(1);

    expect((await undoAsAdmin(admin, changeId)).status).toBe("undone");
    const undone = (await getBandEditData(bandId))!;
    expect(undone.draft.members).toEqual([]);
    expect(await db.lineupEntry.count()).toBe(0);
    expect(await db.lineupInstrument.count()).toBe(0);
  });

  it("changes a member's certainty and instruments, then removes the member", async () => {
    await saveBand((draft) => {
      draft.members = [{ key: "member-new-1", id: null, rev: 1, removed: false, personId, personLabel: "Test Writer", date: NO_DATE, certainty: "CONFIRMED", sings: false, instruments: [{ instrumentId: guitarId, id: null }], citations: [] }];
    });
    await saveBand((draft) => {
      draft.members[0].certainty = "PROBABLE";
      draft.members[0].instruments = [{ instrumentId: bassId, id: null }];
    });
    const changed = (await getBandEditData(bandId))!.draft.members[0];
    expect(changed).toMatchObject({ certainty: "PROBABLE", instruments: [{ instrumentId: bassId }] });
    await saveBand((draft) => {
      draft.members[0].removed = true;
    });
    expect((await getBandEditData(bandId))!.draft.members).toEqual([]);
    expect(await db.lineupInstrument.count()).toBe(0);
  });

  const member = (patch: Partial<MemberRow>): MemberRow => ({ key: "member-new-1", id: null, rev: 1, removed: false, personId, personLabel: "Test Writer", date: NO_DATE, certainty: "CONFIRMED", sings: false, instruments: [], citations: [], ...patch });
  const makeShow = async (year: number, month: number | null = null) => {
    const entity = await db.entity.create({ data: { kind: "SHOW" } });
    await db.show.create({ data: { id: entity.id, bandId, dateYear: year, dateMonth: month, showTypeId: (await db.showType.findFirstOrThrow()).id } });
    return entity.id;
  };

  it("makes a person in the same save as the member, and one undo takes both", async () => {
    const changeId = await saveBand((draft) => {
      draft.members = [member({ personId: -1, personLabel: "Invented Newcomer" })];
    });
    const made = await db.person.findFirstOrThrow({ where: { name: "Invented Newcomer" } });
    expect(made.key).toBe("invented-newcomer");
    expect((await getBandEditData(bandId))!.draft.members[0].personId).toBe(made.id);
    expect((await undoAsAdmin(admin, changeId)).status).toBe("undone");
    expect(await db.person.count({ where: { name: "Invented Newcomer" } })).toBe(0);
    expect(await db.lineupEntry.count()).toBe(0);
  });

  it("cites a member, and removing the member takes its instruments, citations and notes in one change that undo brings back", async () => {
    const source = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: source.id, key: "invented-notebook", title: "Invented notebook" } });
    await saveBand((draft) => {
      draft.members = [member({ instruments: [{ instrumentId: guitarId, id: null }] })];
    });
    await saveBand((draft) => {
      draft.members[0].citations = [{ key: "cite-new-1", id: null, rev: 0, removed: false, aspect: null, sourceId: source.id, recordingId: null, contributorId: null, label: "", place: "p. 2", citedOn: "", excerpt: "", note: "" }];
    });
    const entryId = (await db.lineupEntry.findFirstOrThrow()).id;
    expect(await db.citation.count({ where: { entityId: entryId } })).toBe(1);
    expect((await getBandEditData(bandId))!.draft.members[0].citations).toMatchObject([{ sourceId: source.id, place: "p. 2" }]);
    const note = await db.note.create({ data: { body: "An invented note." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: entryId } });
    const changeId = await saveBand((draft) => {
      draft.members[0].removed = true;
    });
    expect(await db.lineupEntry.count()).toBe(0);
    expect(await db.noteAttachment.count()).toBe(0);
    expect(await db.lineupInstrument.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
    expect((await undoAsAdmin(admin, changeId)).status).toBe("undone");
    expect(await db.lineupEntry.count()).toBe(1);
    expect(await db.lineupInstrument.count()).toBe(1);
    expect(await db.citation.count()).toBe(1);
    expect(await db.noteAttachment.count()).toBe(1);
  });

  it("reads the strip, the shows outside every member's dates, the members with no dates and the shows by year", async () => {
    await makeShow(1976);
    await makeShow(1978, 5);
    await makeShow(1981);
    await saveBand((draft) => {
      draft.members = [member({ date: { ...NO_DATE, year: "1977", endYear: "1979" } }), member({ key: "member-new-2", personId: hunterId, personLabel: "Robert Hunter" })];
    });
    // Hunter's band: he is a member throughout, so he alone has no dates; his band flag is off by default.
    const data = (await getBandEditData(bandId))!;
    expect(data.undated).toEqual(["Robert Hunter"]);
    expect(data.hunterId).toBe(hunterId);
    expect(data.showsByYear).toEqual([
      { year: 1976, count: 1 },
      { year: 1978, count: 1 },
      { year: 1981, count: 1 },
    ]);
    // The undated member covers every show, so none is outside.
    expect(data.outside.count).toBe(0);
    expect(data.strip?.unit).toBe("year");
    expect(data.strip?.rows.map((r) => r.label)).toEqual(["Test Writer"]);
    // With the undated member gone, the shows the dates do not reach show up, in date order.
    await saveBand((draft) => {
      draft.members[1].removed = true;
    });
    const outside = (await getBandEditData(bandId))!.outside;
    expect(outside).toMatchObject({ count: 2, shows: [{ label: "1976" }, { label: "1981" }] });
    expect(outside.shows[0].href).toMatch(/^\/admin\/shows\/\d+$/);
  });

  it("counts the shows a date change touches in the review", async () => {
    await makeShow(1976);
    await makeShow(1978);
    await saveBand((draft) => {
      draft.members = [member({ date: { ...NO_DATE, year: "1976", endYear: "1978" } })];
    });
    const data = (await getBandEditData(bandId))!;
    const draft: BandDraft = structuredClone(data.draft);
    draft.members[0].date.year = "1977";
    const built = buildBandEdits(bandId, data.rev, data.draft, draft, { shows: data.shows, hunterId: data.hunterId });
    expect(built.notes).toEqual(["This change gives 1 show of the band another lineup: the lineup of a show starts from the band's members."]);
  });

  it("gives the default instruments of each person, for the grey pick", async () => {
    await db.personInstrument.create({ data: { personId, instrumentId: bassId } });
    expect((await getBandEditData(bandId))!.personInstruments).toEqual({ [personId]: [bassId] });
  });

  it("edits a stored outside ID of a person in place: the same row changes, with its version", async () => {
    const system = (await db.linkSystem.findFirst({ orderBy: { id: "asc" } }))!;
    await savePerson(personId, (draft) => {
      draft.externalIds = [{ key: "external-new1", id: null, rev: 0, removed: false, linkSystemId: system.id, value: "test-one" }];
    });
    const stored = await db.externalId.findFirstOrThrow({ where: { entityId: personId } });
    await savePerson(personId, (draft) => {
      expect(draft.externalIds).toMatchObject([{ id: stored.id, value: "test-one" }]);
      draft.externalIds[0].value = " test-two ";
    });
    const edited = await db.externalId.findMany({ where: { entityId: personId } });
    expect(edited).toMatchObject([{ id: stored.id, linkSystemId: system.id, value: "test-two", rev: stored.rev + 1 }]);
    // The draft reads the new value back, on the same row.
    expect((await getPersonEditData(personId))!.draft.externalIds).toMatchObject([{ id: stored.id, value: "test-two" }]);
  });
});
