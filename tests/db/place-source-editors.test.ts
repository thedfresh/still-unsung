import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { addCitation } from "@/lib/citations/cite";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { indexSteps } from "@/lib/data/index-steps";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { switchShowNames } from "@/lib/data/places/switch-name";
import { tree } from "@/lib/data/places/tree";
import { shownPlaceName } from "@/lib/data/labels/shown-place-name";
import { moveKept } from "@/lib/order/move-item";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { createContentMcpServer } from "@/lib/mcp/server";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { PlaceDraft } from "@/lib/places/edit-types";
import { buildPlaceEdits } from "@/lib/places/place-edits";
import type { BuiltEdits } from "@/lib/records/edit-values";
import type { CurrentUser, Role } from "@/lib/roles";
import type { SourceDraft } from "@/lib/sources/edit-types";
import { addContent, moveContent } from "@/lib/sources/content-order";
import { buildSourceEdits } from "@/lib/sources/source-edits";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";
import { addShow, entity, songWorkKind } from "../support/show-builder";

// The place and source editors: every field saves through the shared save,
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
  const built = buildPlaceEdits(id, data.rev, data.draft, draft, data.namesUsed);
  expect(built.problems).toEqual([]);
  return save(built);
}

async function saveSource(id: number, change: (draft: SourceDraft) => void) {
  const data = (await getSourceEditData(id))!;
  const draft: SourceDraft = structuredClone(data.draft);
  change(draft);
  const built = buildSourceEdits(id, data.rev, data.linked, data.draft, draft, data.newWorkKindId);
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
  it("takes previous and next from the list that shows the place: venues, or the place's own kind", async () => {
    // The seeded lists have no "venue" kind; the list's default filter needs one.
    const kind = async (name: string) => (await db.placeKind.upsert({ where: { name }, create: { name }, update: {} })).id;
    const [venue, city] = [await kind("venue"), await kind("city")];
    const place = async (name: string, placeKindId: number | null) => {
      const { id } = await makePlace([name]);
      await db.place.update({ where: { id }, data: { placeKindId } });
      return id;
    };
    const hallA = await place("Invented Hall A", venue);
    const townB = await place("Invented Town B", city);
    const hallC = await place("Invented Hall C", venue);
    const townD = await place("Invented Town D", city);
    const loose = await place("Invented Field", null);

    // HSA-516: opened with no index params, a place steps through the places index as it opens.
    const steps = (id: number) => indexSteps(`/admin/places/${id}`, new URLSearchParams(), db);
    expect(await steps(hallA)).toEqual({ previous: null, next: { href: `/admin/places/${hallC}`, label: "Invented Hall C" } });
    // A city is not in the venues: it takes the index of its own kind, and its links keep that kind.
    expect(await steps(townB)).toEqual({ previous: null, next: { href: `/admin/places/${townD}?type=city`, label: "Invented Town D" } });
    expect(await steps(townD)).toEqual({ previous: { href: `/admin/places/${townB}?type=city`, label: "Invented Town B" }, next: null });
    expect(await steps(loose)).toEqual({ previous: null, next: null });
  });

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

  it("makes a new place of Inside in the same change, and one undo takes it away (HSA-515)", async () => {
    const hall = await makePlace(["Invented Hall"]);
    const result = await savePlace(hall.id, (draft) => ((draft.parentId = -1), (draft.parentLabel = "Invented  County ")));
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPlaceEditData(hall.id))!;
    expect(back.draft.parentLabel).toBe("Invented County");
    expect(back.chain).toEqual(["Invented County"]);
    expect(await db.changeset.count()).toBe(1);
    expect(back.changes[0].changesetId).toBe(result.changesetId);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect((await getPlaceEditData(hall.id))!.draft.parentId).toBeNull();
    expect(await db.placeName.count({ where: { name: "Invented County" } })).toBe(0);
  });

  it("makes no place when Inside is cleared before the save (HSA-515)", async () => {
    const hall = await makePlace(["Invented Hall"]);
    const result = await savePlace(hall.id, (draft) => {
      draft.parentId = -1;
      draft.parentLabel = "Invented County";
      draft.parentId = null;
      draft.parentLabel = "";
      draft.fields.pageText = "A hall.";
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    expect(await db.place.count()).toBe(1);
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
    expect(data.namesUsed.map((u) => [u.nameId, u.shows, u.firstYear, u.lastYear])).toEqual([[hall.nameIds[0], 1, 1975, 1975], [hall.nameIds[1], 0, null, null]]);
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

  // HSA-537: one ↑ in the Names card is one moved row; the save writes the new order, and the name
  // the site shows is the one the order rule picks from it.
  it("saves an order moved with ↑, and the public name follows the order rule", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex", "Invented Hall Last"]);
    const publicName = async () => (await tree(db)).byId.get(hall.id)?.name;
    expect(await publicName()).toBe(shownPlaceName(["Invented Hall", "Invented Hall Annex", "Invented Hall Last"]));
    const result = await savePlace(hall.id, (draft) => {
      // ↑ on the last name: the move the card makes.
      draft.names = moveKept(draft.names, 2, 1);
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const order = (await getPlaceEditData(hall.id))!.draft.names.map((n) => n.name);
    expect(order).toEqual(["Invented Hall", "Invented Hall Last", "Invented Hall Annex"]);
    expect(await publicName()).toBe(shownPlaceName(order));
    expect(await publicName()).toBe("Invented Hall Annex");
  });

  it("derives the first and last year of each name from the shows", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    for (const [year, nameIndex] of [[1971, 0], [1985, 0], [1990, 1]] as const) {
      const showId = await addShow({ slug: `${year}-01-01`, year, month: 1, day: 1, placeId: hall.id });
      await db.show.update({ where: { id: showId }, data: { placeNameId: hall.nameIds[nameIndex] } });
    }
    const used = (await getPlaceEditData(hall.id))!.namesUsed;
    expect(used.map((u) => [u.nameId, u.shows, u.firstYear, u.lastYear])).toEqual([[hall.nameIds[0], 2, 1971, 1985], [hall.nameIds[1], 1, 1990, 1990]]);
  });

  it("saves a name's note and citation with the rest, reads them back, and deletes the name with what hangs from it", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    const source = await db.source.create({ data: { id: await entity("SOURCE"), key: "invented-article", title: "Invented article" } });
    const result = await savePlace(hall.id, (draft) => {
      draft.names[1].notes.push({ key: "note-new-1", id: null, rev: 1, removed: false, attachmentId: null, body: "Renamed after a sale.", publicMark: true, alsoAttachedTo: 0 });
      draft.names[1].citations.push({ key: "cite-new-1", id: null, rev: 1, removed: false, aspect: null, sourceId: source.id, recordingId: null, contributorId: null, label: "", place: "p. 4", citedOn: "", excerpt: "", note: "" });
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPlaceEditData(hall.id))!;
    expect(back.draft.names[0].notes).toEqual([]);
    expect(back.draft.names[1].notes.map((n) => [n.body, n.publicMark])).toEqual([["Renamed after a sale.", true]]);
    expect(back.draft.names[1].citations.map((c) => [c.sourceId, c.place])).toEqual([[source.id, "p. 4"]]);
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

  it("saves a citation that the panel's cite form added to the draft, with its details, as one change (HSA-539)", async () => {
    const hall = await makePlace(["Invented Hall"]);
    const source = await db.source.create({ data: { id: await entity("SOURCE"), key: "invented-poster", title: "Invented poster" } });
    // "Add the citation" puts the citation in the draft with `addCitation`, as the form's `onAdd` does; Save sends it.
    const values = { by: { sourceId: source.id, recordingId: null, contributorId: null, label: 'source "Invented poster"', sourceTitle: "Invented poster" }, place: "the poster", citedOn: "", excerpt: "Doors at 8", note: "a poster, not a ticket" };
    const result = await savePlace(hall.id, (draft) => {
      draft.citations = addCitation(draft.citations, "cite-new-1", null, values);
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const back = (await getPlaceEditData(hall.id))!;
    expect(back.draft.citations.map((c) => [c.aspect, c.sourceId, c.place, c.excerpt, c.note])).toEqual([[null, source.id, "the poster", "Doors at 8", "a poster, not a ticket"]]);
    expect(await db.changeset.count()).toBe(1);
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
    expect((await getPlaceEditData(hall.id))!.namesUsed.map((u) => [u.nameId, u.shows, u.firstYear, u.lastYear])).toEqual([[hall.nameIds[0], 0, null, null], [hall.nameIds[1], 2, 1971, 1972]]);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect((await db.show.findMany({ where: { id: { in: [first, second] } }, select: { placeNameId: true } })).map((s) => s.placeNameId)).toEqual([hall.nameIds[0], hall.nameIds[0]]);
  });

  it("counts a show with no name of its own under the latest name, as the public page does, and says so on a reorder", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    await addShow({ slug: "1971-01-01", year: 1971, month: 1, day: 1, placeId: hall.id });
    await addShow({ slug: "1980-01-01", year: 1980, month: 1, day: 1, placeId: hall.id });
    const named = await addShow({ slug: "1975-01-01", year: 1975, month: 1, day: 1, placeId: hall.id });
    await db.show.update({ where: { id: named }, data: { placeNameId: hall.nameIds[0] } });
    const data = (await getPlaceEditData(hall.id))!;
    expect(data.namesUsed.map((u) => [u.nameId, u.shows, u.unnamed, u.firstYear, u.lastYear])).toEqual([[hall.nameIds[0], 1, 0, 1975, 1975], [hall.nameIds[1], 2, 2, 1971, 1980]]);
    // The editor and the public page read the one rule: the latest name has the same count.
    await db.place.update({ where: { id: hall.id }, data: { slug: "invented-hall-annex" } });
    const page = (await getPublicPlacePage("invented-hall-annex"))!;
    expect(page.names.map((n) => [n.latest, n.shows])).toEqual([[false, 1], [true, 2]]);

    // A reorder makes the first name the latest: the two unnamed shows change their name, and the review says so.
    const draft: PlaceDraft = structuredClone(data.draft);
    draft.names = [draft.names[1], draft.names[0]];
    const built = buildPlaceEdits(hall.id, data.rev, data.draft, draft, data.namesUsed);
    expect(built.notes).toEqual(['2 shows without their own name will show "Invented Hall" instead of "Invented Hall Annex".']);
    // Removing the latest name is blocked while those shows use it.
    const removing: PlaceDraft = structuredClone(data.draft);
    removing.names[1].removed = true;
    expect(buildPlaceEdits(hall.id, data.rev, data.draft, removing, data.namesUsed).problems.join(" ")).toContain("2 shows use it");
    // The save refuses it too, for a delete that does not come from the editor.
    const placeName = await db.placeName.findUniqueOrThrow({ where: { id: hall.nameIds[1] } });
    await expect(save({ edits: [{ op: "delete", type: "PlaceName", id: placeName.id, rev: placeName.rev, withParts: true }], problems: [] })).rejects.toThrow(/2 shows use it/);
    expect(await db.placeName.count({ where: { placeId: hall.id } })).toBe(2);
  });

  it("refuses to remove a name that holds an outside ID or that another record mentions, and says why", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    const other = await makePlace(["Invented Barn"]);
    const link = await db.linkSystem.create({ data: { name: "Invented Wiki", purpose: "IDENTIFY", urlTemplate: "https://example.test/{value}" } });
    const kind = await db.referenceKind.create({ data: { name: "invented mention" } });
    const gone = (id: number) => db.placeName.findUniqueOrThrow({ where: { id } }).then((n) => save({ edits: [{ op: "delete", type: "PlaceName", id, rev: n.rev, withParts: true }], problems: [] }));

    // An outside ID.
    const outside = await db.externalId.create({ data: { entityId: hall.nameIds[0], linkSystemId: link.id, value: "invented-1" } });
    const withId = (await getPlaceEditData(hall.id))!;
    expect(withId.namesUsed[0]).toMatchObject({ outsideIds: 1, mentionedOn: [] });
    const removing: PlaceDraft = structuredClone(withId.draft);
    removing.names[0].removed = true;
    expect(buildPlaceEdits(hall.id, withId.rev, withId.draft, removing, withId.namesUsed).problems.join(" ")).toContain("holds 1 outside ID");
    await expect(gone(hall.nameIds[0])).rejects.toThrow(/holds 1 outside ID/);
    expect(await db.externalId.count()).toBe(1);
    await db.externalId.delete({ where: { id: outside.id } });

    // A mention of the name on another record (here, the other place).
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: other.id, toId: hall.nameIds[0], referenceKindId: kind.id } });
    const mentioned = (await getPlaceEditData(hall.id))!;
    expect(mentioned.namesUsed[0].mentionedOn).toHaveLength(1);
    await expect(gone(hall.nameIds[0])).rejects.toThrow(/1 mention names it/);
    expect(await db.reference.count()).toBe(1);
    expect(await db.placeName.count({ where: { placeId: hall.id } })).toBe(2);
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
      draft.contents = [{ key: "content-new-1", id: null, rev: 1, removed: false, workId, workLabel: "Invented Tune", versionId: "", versionLabel: "", place: "side A, track 2", position: "2" }];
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

  it("changes and moves creators in place, so their IDs stay and each change undoes, and removes one", async () => {
    const id = await makeSource(false);
    await db.sourceCreator.createMany({ data: [{ sourceId: id, position: 1, name: "First Writer", creatorType: "author" }, { sourceId: id, position: 2, name: "Second Writer", creatorType: "author" }] });
    const stored = async () => (await db.sourceCreator.findMany({ where: { sourceId: id }, orderBy: { position: "asc" } })).map((c) => [c.id, c.name, c.creatorType, c.position]);
    const [first, second] = (await stored()).map((row) => row[0]);
    // HSA-511: a changed creator keeps its place and its ID.
    const changed = await saveSource(id, (draft) => (draft.creators[0].creatorType = "editor"));
    if (changed.status !== "saved") throw new Error(JSON.stringify(changed));
    expect(await stored()).toEqual([[first, "First Writer", "editor", 1], [second, "Second Writer", "author", 2]]);
    // Creator 2 moves above creator 1: both keep their IDs.
    const moved = await saveSource(id, (draft) => (draft.creators = [draft.creators[1], draft.creators[0]]));
    if (moved.status !== "saved") throw new Error(JSON.stringify(moved));
    expect(await stored()).toEqual([[second, "Second Writer", "author", 2], [first, "First Writer", "editor", 3]]);
    expect((await getSourceEditData(id))!.draft.creators.map((c) => c.name)).toEqual(["Second Writer", "First Writer"]);
    // The move undoes, then the earlier change to the moved creator undoes too.
    expect((await undoAsAdmin(admin, moved.changesetId)).status).toBe("undone");
    expect((await undoAsAdmin(admin, changed.changesetId)).status).toBe("undone");
    expect(await stored()).toEqual([[first, "First Writer", "author", 1], [second, "Second Writer", "author", 2]]);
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
    await saveSource(id, (draft) => (draft.contents = moveContent(draft.contents, 0, 1)));
    const rows = await db.sourceWork.findMany({ where: { sourceId: id }, orderBy: { position: "asc" } });
    expect(rows.map((row) => row.workId)).toEqual([b.id, a.id]);
  });

  it("saves a new content last when the stored contents have no order", async () => {
    const id = await makeSource(false);
    const kind = await songWorkKind();
    const work = async (title: string) => (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: kind } })).id;
    const [a, b, c] = [await work("Invented A"), await work("Invented B"), await work("Invented C")];
    // As an imported album link with no track, or a row added from the work editor: no position.
    await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: id, workId: a } });
    await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: id, workId: b } });
    const result = await saveSource(id, (draft) => (draft.contents = addContent(draft.contents, { key: "content-new-1", id: null, rev: 1, removed: false, workId: c, workLabel: "Invented C", versionId: "", versionLabel: "", place: "", position: "" })));
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    expect((await getSourceEditData(id))!.draft.contents.map((row) => row.workId)).toEqual([a, b, c]);
  });

  it("makes a new work of a content in the same change, once for one title, and one undo takes it away (HSA-515)", async () => {
    const id = await makeSource(false);
    const kind = await songWorkKind();
    const content = (key: string, place: string) => ({ key, id: null, rev: 1, removed: false, workId: -1, workLabel: "Invented New Song", versionId: "", versionLabel: "", place, position: "" });
    const result = await saveSource(id, (draft) => {
      draft.contents = addContent(draft.contents, content("content-new-1", "side 1"));
      draft.contents = addContent(draft.contents, content("content-new-2", "side 2"));
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    const works = await db.work.findMany({ where: { title: "Invented New Song" } });
    expect(works.map((w) => w.workKindId)).toEqual([kind]);
    const back = (await getSourceEditData(id))!;
    expect(back.draft.contents.map((row) => [row.workId, row.workLabel, row.place])).toEqual([
      [works[0].id, "Invented New Song", "side 1"],
      [works[0].id, "Invented New Song", "side 2"],
    ]);
    expect(await db.changeset.count()).toBe(1);

    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect(await db.work.count({ where: { title: "Invented New Song" } })).toBe(0);
    expect(await db.sourceWork.count({ where: { sourceId: id } })).toBe(0);
  });

  it("makes no work when the content is removed before the save (HSA-515)", async () => {
    const id = await makeSource(false);
    const result = await saveSource(id, (draft) => {
      draft.contents = addContent(draft.contents, { key: "content-new-1", id: null, rev: 1, removed: true, workId: -1, workLabel: "Invented Dropped Song", versionId: "", versionLabel: "", place: "", position: "" });
      draft.fields.pageText = "A list.";
    });
    if (result.status !== "saved") throw new Error(JSON.stringify(result));
    expect(await db.work.count({ where: { title: "Invented Dropped Song" } })).toBe(0);
  });
});

describe("the shows of a place name, through the agent's tool", () => {
  it("refuses switch_place_name with the name of another place, in preview_action and in buildAction", async () => {
    const hall = await makePlace(["Invented Hall", "Invented Hall Annex"]);
    const barn = await makePlace(["Invented Barn"]);
    const show = await addShow({ slug: "1971-01-01", year: 1971, month: 1, day: 1, placeId: hall.id });
    await expect(buildActionEdits({ action: "switch_place_name", showIds: [show], placeNameId: barn.nameIds[0] })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining("A show keeps its place") });
    await expect(buildActionEdits({ action: "switch_place_name", showIds: [show], placeNameId: hall.nameIds[1] })).resolves.toEqual([expect.objectContaining({ op: "update", type: "Show", id: show, fields: { placeNameId: hall.nameIds[1] } })]);

    const agent: CurrentUser = { id: (await addUser({ email: "agent@example.test", role: "AGENT" })).id, email: "agent@example.test", name: null, role: "AGENT", via: "token" };
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([createContentMcpServer(agent).connect(serverSide), client.connect(clientSide)]);
    try {
      const call = async (placeNameId: number) =>
        (await client.callTool({ name: "preview_action", arguments: { evidence: { ownKnowledge: true }, action: "switch_place_name", showIds: [show], placeNameId } })) as { content: Array<{ text: string }>; isError?: boolean };
      const refused = await call(barn.nameIds[0]);
      expect(refused.isError).toBe(true);
      expect(refused.content[0].text).toContain("A show keeps its place");
      expect((await db.show.findUniqueOrThrow({ where: { id: show } })).placeNameId).toBeNull();
      expect(await db.changeset.count()).toBe(0);
      const allowed = await call(hall.nameIds[1]);
      expect(allowed.isError ?? false).toBe(false);
    } finally {
      await client.close();
    }
  });
});
