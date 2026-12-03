import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { agentActor } from "../support/actors";
import { applyChanges } from "@/lib/data/changes/apply";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { previewChanges } from "@/lib/data/changes/preview";
import { listEntities } from "@/lib/data/entity-lists";
import { searchPicker } from "@/lib/data/picker";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { addBill, addNote, addSegment, addSet, moveBill, moveSegment, moveSet, nestSegment, patchBill, patchNote, patchSegment, patchSet, removeBill, removeNote, unnestSegment } from "@/lib/shows/draft-ops";
import { BLANK_SEGMENT, parsePlacement } from "@/lib/shows/edit-edits";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let bandId: number;
let workId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const signedOut = async (): Promise<CurrentUser> => {
  throw new AppError("unauthorized");
};
const own = { ownKnowledge: true };

const load = async () => (await getShowEditData(showId))!;
const setTypes = async () => (await load()).setTypes;

/** What the page does on load: the stored show is the base and the working copy. */
const open = async () => draftOfData(await load());

/**
 * Save a draft as the editor does: the ticked changes (all by default) go as the edits of one
 * shared admin save. The save must make exactly one changeset.
 */
async function save(base: DraftDoc, work: DraftDoc, only?: string[]) {
  const changes = buildChanges(base, work, await setTypes());
  const keys = new Set(only ?? changes.map((c) => c.key));
  const bad = changes.find((c) => c.error);
  if (bad) throw new Error(bad.error);
  const before = await db.changeset.count();
  const result = await saveAdminChanges({ edits: editsOf(changes, keys), evidence: own }, asAdmin);
  expect(result.status, JSON.stringify(result)).toBe("saved");
  expect(await db.changeset.count()).toBe(before + 1);
  return db.changeset.findFirstOrThrow({ orderBy: { id: "desc" }, include: { items: true } });
}

/** Edit the show through the draft, save it, and read the show again. */
async function change(edit: (doc: DraftDoc) => DraftDoc) {
  const base = await open();
  const set = await save(base, edit(base));
  return { set, show: await load() };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23 } });
  showId = show.id;
  const band = await db.entity.create({ data: { kind: "BAND" } });
  await db.band.create({ data: { id: band.id, name: "The Test Band" } });
  bandId = band.id;
  const work = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: work.id, title: "Test Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  workId = work.id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("show fields", () => {
  it("saves a partial date, the place with its name and the band as one changeset", async () => {
    const place = await db.entity.create({ data: { kind: "PLACE" } });
    await db.place.create({ data: { id: place.id } });
    const name1 = await db.entity.create({ data: { kind: "PLACE_NAME" } });
    await db.placeName.create({ data: { id: name1.id, placeId: place.id, name: "Old Hall", position: 1 } });
    const name2 = await db.entity.create({ data: { kind: "PLACE_NAME" } });
    await db.placeName.create({ data: { id: name2.id, placeId: place.id, name: "New Hall", position: 2 } });
    const { set } = await change((d) => ({
      ...d,
      show: { ...d.show, fields: { ...d.show.fields, day: "", month: "6", placeId: place.id, placeNameId: name2.id, bandId, status: "CANCELED" } },
    }));
    expect(set.items).toHaveLength(1);
    const row = await db.show.findUniqueOrThrow({ where: { id: showId } });
    expect([row.dateYear, row.dateMonth, row.dateDay]).toEqual([1978, 6, null]);
    expect([row.placeId, row.placeNameId, row.bandId, row.status]).toEqual([place.id, name2.id, bandId, "CANCELED"]);
    expect(set.path).toBe("ADMIN");
  });

  it("refuses a stale rev, writes nothing and returns both versions", async () => {
    const base = await open();
    const first = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "First" } } };
    const second = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "Second" } } };
    await save(base, first);
    const changes = buildChanges(base, second, await setTypes());
    const before = await db.changeset.count({ where: { status: "APPLIED" } });
    const result = await saveAdminChanges({ edits: editsOf(changes, new Set(["show"])), evidence: own }, asAdmin);
    expect(result.status).toBe("conflict");
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(before);
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).billedAs).toBe("First");
  });

  it("makes no change and reads no data for a signed-out request", async () => {
    const base = await open();
    const work = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "No" } } };
    const edits = editsOf(buildChanges(base, work, await setTypes()), new Set(["show"]));
    await expect(saveAdminChanges({ edits, evidence: own }, signedOut)).rejects.toMatchObject({ code: "unauthorized" });
    expect(await db.changeset.count()).toBe(0);
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).billedAs).toBeNull();
  });
});

describe("sets and segments", () => {
  it("saves a new set with new segments, one inside another, as one changeset", async () => {
    const typeId = (await db.setType.findFirstOrThrow()).id;
    const { set, show } = await change((d) => {
      let doc = addSet(d, typeId);
      doc = addSegment(doc, "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "one", workId }, "Test Song");
      doc = addSegment(doc, "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "two" }, null);
      doc = addSegment(doc, "set-new1", parsePlacement("inside:seg-new3"), { ...BLANK_SEGMENT, summary: "two-a" }, null);
      return doc;
    });
    expect(set.items).toHaveLength(4);
    expect(show.sets).toHaveLength(1);
    expect(show.sets[0].segments.map((s) => `${s.number}:${s.summary}:${s.depth}`)).toEqual(["1:one:0", "2:two:0", "2.1:two-a:1"]);
    expect(show.sets[0].segments[0].workTitle).toBe("Test Song");
  });

  it("changes a set type and moves a set", async () => {
    const [first, second] = await setTypes();
    await change((d) => addSet(addSet(d, first.id), second.id));
    let show = await load();
    expect(show.sets.map((s) => s.position)).toEqual([1, 2]);
    const [a, b] = show.sets.map((s) => s.id);
    ({ show } = await change((d) => patchSet(d, `set-${a}`, { setTypeId: second.id })));
    expect(show.sets[0].setTypeId).toBe(second.id);
    ({ show } = await change((d) => moveSet(d, `set-${b}`, -1)));
    expect(show.sets.map((s) => s.id)).toEqual([b, a]);
  });

  it("adds segments after and inside a stored one, with the right order and parent", async () => {
    const typeId = (await db.setType.findFirstOrThrow()).id;
    await change((d) => addSegment(addSegment(addSet(d, typeId), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "one" }, null), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "three" }, null));
    const first = (await load()).sets[0].segments[0].id;
    await change((d) => addSegment(d, d.sets[0].key, parsePlacement(`after:seg-${first}`), { ...BLANK_SEGMENT, summary: "two" }, null));
    const third = (await load()).sets[0].segments.find((s) => s.summary === "three")!.id;
    const { show } = await change((d) => addSegment(d, d.sets[0].key, parsePlacement(`inside:seg-${third}`), { ...BLANK_SEGMENT, summary: "three-a" }, null));
    expect(show.sets[0].segments.map((s) => `${s.number}:${s.summary}:${s.depth}`)).toEqual(["1:one:0", "2:two:0", "3:three:0", "3.1:three-a:1"]);
  });

  it("edits a segment's fields, moves it, nests it and takes it out", async () => {
    const typeId = (await db.setType.findFirstOrThrow()).id;
    await change((d) => ["a", "b", "c"].reduce((doc, summary) => addSegment(doc, "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary }, null), addSet(d, typeId)));
    const keyOf = async (summary: string) => `seg-${(await load()).sets[0].segments.find((s) => s.summary === summary)!.id}`;
    const order = async () => (await load()).sets[0].segments.map((s) => `${s.summary}:${s.depth}`);
    const [a, b, c] = [await keyOf("a"), await keyOf("b"), await keyOf("c")];
    const setKey = `set-${(await load()).sets[0].id}`;

    const moved = await change((d) => moveSegment(d, setKey, c, -1));
    expect(moved.set.items).toHaveLength(1);
    expect(await order()).toEqual(["a:0", "c:0", "b:0"]);

    await change((d) => nestSegment(d, setKey, c));
    expect((await load()).sets[0].segments.find((s) => s.summary === "c")!.number).toBe("1.1");
    await change((d) => unnestSegment(d, setKey, c));
    expect(await order()).toEqual(["a:0", "c:0", "b:0"]);

    const { set } = await change((d) =>
      patchSegment(d, setKey, b, { values: { ...BLANK_SEGMENT, summary: "b", delivery: "SUNG", extent: "ABORTED", joinsNext: true, portionNote: "first verse", workId } }),
    );
    expect(set.items).toHaveLength(1);
    const stored = await db.segment.findFirstOrThrow({ where: { summary: "b" } });
    expect([stored.delivery, stored.extent, stored.joinsNext, stored.portionNote, stored.workId]).toEqual(["SUNG", "ABORTED", "RUNS_INTO", "first verse", workId]);
    expect(a).toMatch(/^seg-/);
  });

  it("drops extent and portion for a spoken segment", async () => {
    const typeId = (await db.setType.findFirstOrThrow()).id;
    await change((d) => addSegment(addSet(d, typeId), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, delivery: "SPOKEN", extent: "PARTIAL", portionNote: "x" }, null));
    const stored = await db.segment.findFirstOrThrow();
    expect([stored.delivery, stored.extent, stored.portionNote]).toEqual(["SPOKEN", "COMPLETE", null]);
  });
});

describe("bill and notes", () => {
  it("adds, moves, changes and removes bill entries", async () => {
    const add = (d: DraftDoc, role: string, certainty: string) => addBill(d, { kind: "band", id: bandId }, "The Test Band", role, certainty);
    await change((d) => add(add(d, "HEADLINER", "CONFIRMED"), "OPENER", "PROBABLE"));
    let bill = (await load()).bill;
    expect(bill.map((b) => b.role)).toEqual(["HEADLINER", "OPENER"]);
    ({ bill } = (await change((d) => moveBill(d, `bill-${bill[1].id}`, -1))).show);
    expect(bill.map((b) => b.role)).toEqual(["OPENER", "HEADLINER"]);
    ({ bill } = (await change((d) => patchBill(d, `bill-${bill[0].id}`, { certainty: "POSSIBLE" }))).show);
    expect(bill[0].certainty).toBe("POSSIBLE");
    ({ bill } = (await change((d) => removeBill(d, `bill-${bill[0].id}`))).show);
    expect(bill.map((b) => b.role)).toEqual(["HEADLINER"]);
  });

  it("adds a note with its link in one changeset, edits it and removes it", async () => {
    const { set } = await change((d) => addNote(d, "A private remark.", false));
    expect(set.items.map((i) => i.tableName).sort()).toEqual(["note_attachments", "notes"]);
    let note = (await load()).notes[0];
    expect([note.body, note.isPublic]).toEqual(["A private remark.", false]);
    await change((d) => patchNote(patchNote(d, `note-${note.attachmentId}`, { body: "A public remark." }), `note-${note.attachmentId}`, { isPublic: true }));
    note = (await load()).notes[0];
    expect([note.body, note.isPublic]).toEqual(["A public remark.", true]);
    await change((d) => removeNote(d, `note-${note.attachmentId}`));
    expect((await load()).notes).toHaveLength(0);
    expect(await db.note.count()).toBe(0);
  });

  it("keeps a removed note that another record still uses", async () => {
    await change((d) => addNote(d, "A shared remark.", false));
    const note = (await load()).notes[0];
    await db.noteAttachment.create({ data: { noteId: note.noteId, entityId: bandId } });
    const shared = (await load()).notes[0];
    expect(shared.alsoAttachedTo).toBe(1);
    await change((d) => removeNote(d, `note-${shared.attachmentId}`));
    expect((await load()).notes).toHaveLength(0);
    expect(await db.note.count({ where: { id: note.noteId } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { noteId: note.noteId, entityId: bandId } })).toBe(1);
  });
});

describe("one draft, many parts", () => {
  it("saves the show, the bill, a set, a segment and a note together as one changeset", async () => {
    const typeId = (await db.setType.findFirstOrThrow()).id;
    const { set, show } = await change((d) => {
      let doc = { ...d, show: { ...d.show, fields: { ...d.show.fields, billedAs: "Flyer" } } };
      doc = addBill(doc, { kind: "band", id: bandId }, "The Test Band", "HEADLINER", "CONFIRMED");
      doc = addSegment(addSet(doc, typeId), "set-new2", { kind: "end" }, { ...BLANK_SEGMENT, summary: "talk" }, null);
      return addNote(doc, "Remark.", false);
    });
    expect(set.items.length).toBe(1 + 1 + 1 + 1 + 2);
    expect([show.billedAs, show.bill.length, show.sets.length, show.notes.length]).toEqual(["Flyer", 1, 1, 1]);
  });

  it("saves only the ticked changes and keeps the others in the draft", async () => {
    const base = await open();
    const work = addNote({ ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "Flyer" } } }, "Later.", false);
    await save(base, work, ["show"]);
    const show = await load();
    expect([show.billedAs, show.notes.length]).toEqual(["Flyer", 0]);
    expect(buildChanges(base, work, show.setTypes).map((c) => c.key)).toEqual(["show", "note-new1"]);
  });
});

describe("the MCP server and the editor", () => {
  const typeId = async () => (await db.setType.findFirstOrThrow()).id;

  it("takes the edits a draft builds in its preview, unchanged", async () => {
    const base = await open();
    let work = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "Flyer" } } };
    work = addBill(work, { kind: "band", id: bandId }, "The Test Band", "OPENER", "POSSIBLE");
    work = addSegment(addSet(work, await typeId()), "set-new2", { kind: "end" }, { ...BLANK_SEGMENT, summary: "talk", workId }, null);
    work = addSegment(work, "set-new2", parsePlacement("inside:seg-new3"), { ...BLANK_SEGMENT, summary: "part" }, null);
    work = addNote(work, "Remark.", true);
    const changes = buildChanges(base, work, await setTypes());
    const edits = editsOf(changes, new Set(changes.map((c) => c.key)));
    const preview = await previewChanges(agentActor(admin.id), { evidence: own, edits });
    expect(preview.warnings).toEqual([]);
    expect(preview.conflicts).toEqual([]);
    expect(preview.token).toBeTruthy();
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(0);
    const applied = await applyChanges(agentActor(admin.id), preview.token as string);
    expect(applied.ok).toBe(true);
    expect((await load()).sets[0].segments.map((s) => s.number)).toEqual(["1", "1.1"]);
  });

  it("lets the editor change a show that an MCP edit changed, and sees an MCP edit made after the draft began as a conflict", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "from the start" }, null));
    const segment = (await load()).sets[0].segments[0];
    const mcp = async (summary: string, rev: number) => {
      const preview = await previewChanges(agentActor(admin.id), { evidence: own, edits: [{ op: "update", type: "Segment", id: segment.id, rev, fields: { summary } }] });
      expect(preview.token).toBeTruthy();
      expect((await applyChanges(agentActor(admin.id), preview.token as string)).ok).toBe(true);
    };
    // The draft starts before the MCP edit.
    const staleBase = await open();
    await mcp("by an agent", segment.rev);
    // A draft that starts after it works from the new version.
    const { show } = await change((d) => patchSegment(d, d.sets[0].key, `seg-${segment.id}`, { values: { ...d.sets[0].segments[0].values, summary: "by the editor" } }));
    expect(show.sets[0].segments[0].summary).toBe("by the editor");
    // The draft that began earlier shows the conflict, and nothing is written.
    const stale = patchSegment(staleBase, staleBase.sets[0].key, `seg-${segment.id}`, { values: { ...staleBase.sets[0].segments[0].values, summary: "too late" } });
    const edits = editsOf(buildChanges(staleBase, stale, show.setTypes), new Set([`seg-${segment.id}`]));
    const result = await saveAdminChanges({ edits, evidence: own }, asAdmin);
    expect(result.status).toBe("conflict");
    expect((await load()).sets[0].segments[0].summary).toBe("by the editor");
  });
});

describe("pickers and lists", () => {
  it("shows a work's variants in the work choices", async () => {
    const version = await db.entity.create({ data: { kind: "VERSION" } });
    await db.version.create({ data: { id: version.id, workId, name: "Studio" } });
    const variant = await db.entity.create({ data: { kind: "VARIANT" } });
    await db.variant.create({ data: { id: variant.id, versionId: version.id, name: "Slow variant" } });
    const [choice] = await searchPicker("work", "test");
    expect(choice).toMatchObject({ id: workId, label: "Test Song", hint: "Variants: Slow variant" });
  });

  it("finds a work or a person by part of an other name, ignoring case", async () => {
    await db.work.update({ where: { id: workId }, data: { otherNames: ["Wharf Rat Blues"] } });
    expect((await searchPicker("work", "harf RAT")).map((c) => c.id)).toEqual([workId]);
    expect(await searchPicker("work", "no such name")).toEqual([]);
    expect(await searchPicker("work", "100%")).toEqual([]);
    const entity = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: entity.id, name: "Jerome Garcia", key: "jerome-garcia", otherNames: ["Captain Trips"] } });
    expect((await searchPicker("person", "tain tri")).map((c) => c.id)).toEqual([entity.id]);
    expect(await searchPicker("person", "zzz")).toEqual([]);
  });

  it("sorts names without a leading The, A or An", async () => {
    for (const name of ["Cats", "The Aces", "A Boat"]) {
      const band = await db.entity.create({ data: { kind: "BAND" } });
      await db.band.create({ data: { id: band.id, name } });
    }
    const names = (await listEntities("bands", "", "name", 1)).rows.map((r) => r.name);
    expect(names).toEqual(["The Aces", "A Boat", "Cats", "The Test Band"]);
    const searched = await listEntities("bands", "boat", "name", 1);
    expect(searched.rows.map((r) => r.name)).toEqual(["A Boat"]);
  });
});
