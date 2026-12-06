import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { switchShowNames } from "@/lib/data/places/switch-name";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { PlaceDraft } from "@/lib/places/edit-types";
import { buildPlaceEdits } from "@/lib/places/place-edits";
import type { BuiltEdits } from "@/lib/records/edit-values";
import type { CurrentUser, Role } from "@/lib/roles";
import type { SourceDraft } from "@/lib/sources/edit-types";
import { moveContent } from "@/lib/sources/content-order";
import { buildSourceEdits } from "@/lib/sources/source-edits";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";
import { addShow, entity, songWorkKind } from "../support/show-builder";

// The place and source editors (architecture E5, E9): every field saves through the shared save,
// reads back the same, and one undo reverses it. Invented data only.

const db = getPrisma();
let admin: CurrentUser;

const asUser = (user: CurrentUser) => async (roles: readonly Role[]) => {
  if (!roles.includes(user.role)) throw new AppError("forbidden");
  return user;
};

const save = (built: BuiltEdits) => saveAdminChanges({ edits: built.edits, evidence: { ownKnowledge: true } }, asUser(admin));

async function makePlace(names: string[], parentId: number | null = null) {
  const id = (await db.place.create({ data: { id: await entity("PLACE"), parentId } })).id;
  const nameIds: number[] = [];
  for (const [index, name] of names.entries()) nameIds.push((await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name, position: index + 1 } })).id);
  return { id, nameIds };
}

async function savePlace(id: number, change: (draft: PlaceDraft) => void) {
  const data = (await getPlaceEditData(id))!;
  const draft: PlaceDraft = structuredClone(data.draft);
  change(draft);
  const built = buildPlaceEdits(id, data.rev, data.draft, draft);
  expect(built.problems).toEqual([]);
  return save(built);
}

async function saveSource(id: number, change: (draft: SourceDraft) => void) {
  const data = (await getSourceEditData(id))!;
  const draft: SourceDraft = structuredClone(data.draft);
  change(draft);
  const built = buildSourceEdits(id, data.rev, data.linked, data.draft, draft);
  expect(built.problems).toEqual([]);
  return save(built);
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin } = await seedAdminSegment(db));
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the place editor", () => {
  it("saves the kind, the parent and the names in one change, reads them back, and undoes them as one", async () => {
    const county = await makePlace(["Invented County"]);
    const hall = await makePlace(["Invented Hall"]);
    const cityKind = (await db.placeKind.findFirstOrThrow({ where: { name: "city" } })).id;
    const result = await savePlace(hall.id, (draft) => {
      draft.fields = { ...draft.fields, placeKindId: String(cityKind), pageText: "A hall.", publicMark: false };
      draft.parentId = county.id;
      draft.names[0].name = "Invented Hall East";
      draft.names.push({ key: "name-new-1", id: null, rev: 1, removed: false, name: "Invented Hall West", position: 2, notes: [], citations: [] });
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPlaceEditData(hall.id))!;
    expect(back.draft.fields).toMatchObject({ placeKindId: String(cityKind), pageText: "A hall.", publicMark: false });
    expect(back.draft.parentId).toBe(county.id);
    expect(back.draft.parentLabel).toBe("Invented County");
    expect(back.draft.names.map((n) => [n.name, n.position])).toEqual([["Invented Hall East", 1], ["Invented Hall West", 2]]);
    expect(back.name).toBe("Invented Hall West");
    expect(back.chain).toEqual(["Invented County"]);
    expect((await getPlaceEditData(county.id))!.inside).toEqual(["Invented Hall West (city)"]);
    expect(back.changes[0].changesetId).toBe(result.changesetId);
    expect(await db.changeset.count()).toBe(1);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    const undone = (await getPlaceEditData(hall.id))!;
    expect(undone.draft.parentId).toBeNull();
    expect(undone.draft.fields).toMatchObject({ placeKindId: "", pageText: "", publicMark: true });
    expect(undone.draft.names.map((n) => n.name)).toEqual(["Invented Hall"]);
  });

  it("refuses a place that would sit inside itself, at any depth, and writes nothing", async () => {
    const outer = await makePlace(["Invented County"]);
    const middle = await makePlace(["Invented Town"], outer.id);
    const inner = await makePlace(["Invented Hall"], middle.id);
    await expect(savePlace(outer.id, (draft) => ((draft.parentId = inner.id), (draft.parentLabel = "Invented Hall")))).rejects.toThrow(/sits inside itself/);
    await expect(savePlace(outer.id, (draft) => ((draft.parentId = outer.id), (draft.parentLabel = "Invented County")))).rejects.toThrow(/inside itself/);
    expect((await db.place.findUniqueOrThrow({ where: { id: outer.id } })).parentId).toBeNull();
    expect(await db.changeset.count()).toBe(0);
  });

  it("removes a name no show uses, and refuses to remove a name a show uses, in plain words", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    const showId = await addShow({ slug: "1975-02-02", year: 1975, month: 2, day: 2, placeId: hall.id });
    await db.show.update({ where: { id: showId }, data: { placeNameId: hall.nameIds[0] } });
    const data = (await getPlaceEditData(hall.id))!;
    expect(data.namesUsed).toEqual([{ nameId: hall.nameIds[0], shows: 1, firstYear: 1975, lastYear: 1975 }]);
    await expect(savePlace(hall.id, (draft) => (draft.names[0].removed = true))).rejects.toThrow();
    expect(await db.placeName.count({ where: { placeId: hall.id } })).toBe(2);
    await savePlace(hall.id, (draft) => (draft.names[1].removed = true));
    expect((await db.placeName.findMany({ where: { placeId: hall.id } })).map((n) => n.name)).toEqual(["Invented Hall"]);
  });

  it("reorders the names, so the last one is the latest, and one undo puts the order back", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex", "Invented Hall Last"]);
    const result = await savePlace(hall.id, (draft) => {
      draft.names = [draft.names[2], draft.names[0], draft.names[1]];
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPlaceEditData(hall.id))!;
    expect(back.draft.names.map((n) => n.name)).toEqual(["Invented Hall Last", "Invented Hall", "Invented Hall Annex"]);
    expect(back.name).toBe("Invented Hall Annex");
    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect((await getPlaceEditData(hall.id))!.draft.names.map((n) => n.name)).toEqual(["Invented Hall", "Invented Hall Annex", "Invented Hall Last"]);
  });

  it("derives the first and last year of each name from the shows", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    for (const [year, nameIndex] of [[1971, 0], [1985, 0], [1990, 1]] as const) {
      const showId = await addShow({ slug: `${year}-01-01`, year, month: 1, day: 1, placeId: hall.id });
      await db.show.update({ where: { id: showId }, data: { placeNameId: hall.nameIds[nameIndex] } });
    }
    const used = (await getPlaceEditData(hall.id))!.namesUsed;
    expect(used).toContainEqual({ nameId: hall.nameIds[0], shows: 2, firstYear: 1971, lastYear: 1985 });
    expect(used).toContainEqual({ nameId: hall.nameIds[1], shows: 1, firstYear: 1990, lastYear: 1990 });
  });

  it("saves a name's note and citation with the rest, reads them back, and deletes the name with what hangs from it", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    const source = await db.source.create({ data: { id: await entity("SOURCE"), key: "invented-article", title: "Invented article" } });
    const result = await savePlace(hall.id, (draft) => {
      draft.names[1].notes.push({ key: "note-new-1", id: null, rev: 1, removed: false, attachmentId: null, body: "Renamed after a sale.", publicMark: true, alsoAttachedTo: 0 });
      draft.names[1].citations.push({ key: "citation-new-1", id: null, rev: 1, removed: false, aspect: "", kind: "source", target: String(source.id), targetLabel: "", place: "p. 4", citedOn: "", excerpt: "", note: "" });
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPlaceEditData(hall.id))!;
    expect(back.draft.names[0].notes).toEqual([]);
    expect(back.draft.names[1].notes.map((n) => [n.body, n.publicMark])).toEqual([["Renamed after a sale.", true]]);
    expect(back.draft.names[1].citations.map((c) => [c.target, c.place])).toEqual([[String(source.id), "p. 4"]]);
    // The note is on the name's own record, not on the place.
    expect(back.draft.notes).toEqual([]);

    const gone = await savePlace(hall.id, (draft) => (draft.names[1].removed = true));
    if (gone.status !== "saved") throw new Error(JSON.stringify(gone));
    expect(await db.placeName.count({ where: { placeId: hall.id } })).toBe(1);
    expect(await db.note.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
    expect((await undoAsAdmin(admin, gone.changesetId)).status).toBe("undone");
    const restored = (await getPlaceEditData(hall.id))!;
    expect(restored.draft.names[1].notes.map((n) => n.body)).toEqual(["Renamed after a sale."]);
    expect(restored.draft.names[1].citations).toHaveLength(1);
  });

  it("switches ticked shows to another name of their place in one change, and one undo brings the old name back", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    const other = await makePlace(["Invented Barn"]);
    const first = await addShow({ slug: "1971-01-01", year: 1971, month: 1, day: 1, placeId: hall.id });
    const second = await addShow({ slug: "1972-01-01", year: 1972, month: 1, day: 1, placeId: hall.id });
    await db.show.updateMany({ where: { id: { in: [first, second] } }, data: { placeNameId: hall.nameIds[0] } });
    const elsewhere = await addShow({ slug: "1973-01-01", year: 1973, month: 1, day: 1, placeId: other.id });

    // A show keeps its place: the name must be a name of the place the show is at.
    const refused = await switchShowNames({ showIds: [elsewhere], placeNameId: hall.nameIds[1], evidence: { ownKnowledge: true } }, asUser(admin));
    expect(refused).toMatchObject({ status: "blocked" });

    const result = await switchShowNames({ showIds: [first, second], placeNameId: hall.nameIds[1], evidence: { ownKnowledge: true } }, asUser(admin));
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const shows = await db.show.findMany({ where: { id: { in: [first, second] } }, select: { placeId: true, placeNameId: true } });
    expect(shows).toEqual([{ placeId: hall.id, placeNameId: hall.nameIds[1] }, { placeId: hall.id, placeNameId: hall.nameIds[1] }]);
    expect(await db.changeset.count()).toBe(1);
    expect((await getPlaceEditData(hall.id))!.namesUsed).toEqual([{ nameId: hall.nameIds[1], shows: 2, firstYear: 1971, lastYear: 1972 }]);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect((await db.show.findMany({ where: { id: { in: [first, second] } }, select: { placeNameId: true } })).map((s) => s.placeNameId)).toEqual([hall.nameIds[0], hall.nameIds[0]]);
  });

  it("returns both versions when the place changed since the form opened", async () => {
    const hall = await makePlace(["Invented Hall"]);
    const data = (await getPlaceEditData(hall.id))!;
    const draft: PlaceDraft = structuredClone(data.draft);
    draft.fields.pageText = "Mine";
    const built = buildPlaceEdits(hall.id, data.rev, data.draft, draft);
    await savePlace(hall.id, (d) => (d.fields.pageText = "Theirs"));
    expect((await save(built)).status).toBe("conflict");
  });
});

describe("the source editor", () => {
  async function makeSource(linked: boolean) {
    const id = await entity("SOURCE");
    await db.source.create({ data: { id, key: linked ? "linked-list" : "own-list", title: "Invented list", ...(linked ? { zoteroKey: "ZK-EDIT", zoteroData: {}, syncedAt: new Date() } : {}) } });
    return id;
  }

  it("saves every field of a source with no Zotero link in one change, reads it back, and undoes it as one", async () => {
    const id = await makeSource(false);
    const writer = await db.person.create({ data: { id: await entity("PERSON"), key: "invented-writer", name: "Invented Writer" } });
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Tune", workKindId: await songWorkKind() } })).id;
    const kindId = (await db.sourceKind.findFirstOrThrow()).id;
    const result = await saveSource(id, (draft) => {
      draft.fields = { ...draft.fields, key: "own-list-2", sourceKindId: String(kindId), title: "Invented album", licenseCode: "CC-BY", licenseUrl: "https://example.test/license", rightsHolder: "The invented estate", creditLine: "Courtesy of the estate", sourceUrl: "https://example.test/album", pageText: "An album.", publicMark: false };
      draft.date = { ...draft.date, year: "1974", month: "6" };
      draft.otherNames = ["Invented LP"];
      draft.creators = [{ key: "creator-new-1", id: null, rev: 1, removed: false, name: "Invented Writer", creatorType: "author", personId: writer.id, personLabel: "Invented Writer", position: 1 }];
      draft.contents = [{ key: "content-new-1", id: null, rev: 1, removed: false, workId, workLabel: "Invented Tune", versionId: "", place: "side A, track 2", position: "2" }];
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getSourceEditData(id))!;
    expect(back.draft.fields).toMatchObject({ key: "own-list-2", sourceKindId: String(kindId), title: "Invented album", licenseCode: "CC-BY", rightsHolder: "The invented estate", sourceUrl: "https://example.test/album", pageText: "An album.", publicMark: false });
    expect(back.draft.date).toMatchObject({ year: "1974", month: "6" });
    expect(back.draft.otherNames).toEqual(["Invented LP"]);
    expect(back.draft.creators).toMatchObject([{ name: "Invented Writer", personId: writer.id, position: 1 }]);
    expect(back.draft.contents).toMatchObject([{ workId, place: "side A, track 2", position: "2" }]);
    expect(await db.changeset.count()).toBe(1);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    const undone = (await getSourceEditData(id))!;
    expect(undone.draft.fields).toMatchObject({ key: "own-list", title: "Invented list", licenseCode: "", pageText: "", publicMark: true });
    expect(undone.draft.creators).toEqual([]);
    expect(undone.draft.contents).toEqual([]);
  });

  it("changes a creator by a new row at the end, and removes one", async () => {
    const id = await makeSource(false);
    await db.sourceCreator.createMany({ data: [{ sourceId: id, position: 1, name: "First Writer", creatorType: "author" }, { sourceId: id, position: 2, name: "Second Writer", creatorType: "author" }] });
    await saveSource(id, (draft) => (draft.creators[0].creatorType = "editor"));
    expect((await db.sourceCreator.findMany({ where: { sourceId: id }, orderBy: { position: "asc" } })).map((c) => [c.name, c.creatorType, c.position])).toEqual([["Second Writer", "author", 2], ["First Writer", "editor", 3]]);
    await saveSource(id, (draft) => (draft.creators[0].removed = true));
    expect(await db.sourceCreator.count({ where: { sourceId: id } })).toBe(1);
  });

  it("keeps the title, the date and the creators of a source linked to Zotero read-only, and saves its other fields", async () => {
    const id = await makeSource(true);
    await db.sourceCreator.create({ data: { sourceId: id, position: 1, name: "Zotero Writer", creatorType: "author" } });
    const data = (await getSourceEditData(id))!;
    expect(data.linked).toBe(true);
    await saveSource(id, (draft) => {
      draft.fields.title = "Changed in the form";
      draft.fields.creditLine = "Courtesy of the estate";
      draft.creators[0].removed = true;
    });
    const row = await db.source.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ title: "Invented list", creditLine: "Courtesy of the estate" });
    expect(await db.sourceCreator.count({ where: { sourceId: id } })).toBe(1);
    // An edit that names the title anyway (not from this form) is refused by the shared save.
    const forced = buildSourceEdits(id, data.rev + 1, false, data.draft, { ...data.draft, fields: { ...data.draft.fields, title: "Forced" } });
    await expect(save(forced)).rejects.toThrow(/linked to Zotero/);
  });

  it("saves the extracted text of a source linked to Zotero, and an undo brings the old text back (item 150)", async () => {
    const id = await makeSource(true);
    await db.source.update({ where: { id }, data: { extractedText: "Old invented text." } });
    const result = await saveSource(id, (draft) => (draft.fields.extractedText = "New invented text.\nSecond line."));
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    expect((await db.source.findUniqueOrThrow({ where: { id } })).extractedText).toBe("New invented text.\nSecond line.");
    expect((await getSourceEditData(id))!.draft.fields.extractedText).toBe("New invented text.\nSecond line.");
    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect((await db.source.findUniqueOrThrow({ where: { id } })).extractedText).toBe("Old invented text.");
    // An empty text saves as no text.
    await saveSource(id, (draft) => (draft.fields.extractedText = ""));
    expect((await db.source.findUniqueOrThrow({ where: { id } })).extractedText).toBeNull();
  });

  it("orders the contents with the moves of the form", async () => {
    const id = await makeSource(false);
    const kind = await songWorkKind();
    const [a, b] = [await db.work.create({ data: { id: await entity("WORK"), title: "Invented A", workKindId: kind } }), await db.work.create({ data: { id: await entity("WORK"), title: "Invented B", workKindId: kind } })];
    await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: id, workId: a.id, position: 1 } });
    await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: id, workId: b.id, position: 2 } });
    await saveSource(id, (draft) => (draft.contents = moveContent(draft.contents, draft.contents[0].key, "down")));
    const rows = await db.sourceWork.findMany({ where: { sourceId: id }, orderBy: { position: "asc" } });
    expect(rows.map((row) => row.workId)).toEqual([b.id, a.id]);
  });
});
