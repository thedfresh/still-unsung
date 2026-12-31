import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { resolve } from "@/lib/data/addresses/resolve";
import { applyAdminPreview, saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { tree } from "@/lib/data/places/tree";
import { getPublicPlacePage, getPublicPlaceShows } from "@/lib/data/public/place";
import { fillPlaceName } from "@/lib/data/rules/show-rules";
import { matchNames } from "@/lib/data/search/names";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { PlaceDraft } from "@/lib/places/edit-types";
import { buildPlaceEdits } from "@/lib/places/place-edits";
import type { ParsedEdit } from "@/lib/validation/content";
import type { CurrentUser, Role } from "@/lib/roles";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";
import { addShow, entity } from "../support/show-builder";

// HSA-549, item 194: the curator marks a place's main name. The address follows it, the old address
// redirects, a new show takes it, and each show keeps the name it picked. Invented data only.

const db = getPrisma();
let admin: CurrentUser;
let agentId: string;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
/** Save as the admin does. A change of address stops at the review first; the curator applies it, as here. */
async function save(edits: unknown[]) {
  const result = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, asAdmin);
  return result.status === "preview" ? applyAdminPreview({ token: result.token }, asAdmin) : result;
}

/** A public place with these names, oldest first, and the slug its latest name gives. */
async function makePlace(names: string[], slug: string) {
  const id = await entity("PLACE");
  await db.place.create({ data: { id, slug } });
  const nameIds = await Promise.all(names.map(() => entity("PLACE_NAME")));
  await db.placeName.createMany({ data: names.map((name, i) => ({ id: nameIds[i], placeId: id, name, position: i + 1 })) });
  return { id, nameIds };
}

/** The place editor's save after `change` to its draft: the edits it builds, saved and applied. */
async function savePlace(id: number, change: (draft: PlaceDraft) => void) {
  const stored = await getPlaceEditData(id);
  if (!stored) throw new Error(`No place ${id}`);
  const next = structuredClone(stored.draft);
  change(next);
  const { edits, problems } = buildPlaceEdits(id, stored.rev, stored.draft, next, stored.namesUsed);
  expect(problems).toEqual([]);
  const result = await save(edits);
  if (result.status !== "saved") throw new Error(JSON.stringify(result));
  return result;
}

const placeRow = (id: number) => db.place.findUniqueOrThrow({ where: { id } });

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin } = await seedAdminSegment(db));
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("a place's main name", () => {
  it("is the latest name with no mark; the mark makes an earlier name the title, the address and the search label", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    expect((await getPlaceEditData(cellar.id))!.name).toBe("Invented Door");
    await savePlace(cellar.id, (d) => (d.mainNameId = cellar.nameIds[0]));
    expect((await placeRow(cellar.id)).mainNameId).toBe(cellar.nameIds[0]);
    expect((await getPlaceEditData(cellar.id))!.name).toBe("Invented Cellar Door");
    expect((await tree(db)).byId.get(cellar.id)).toMatchObject({ name: "Invented Cellar Door", mainName: "Invented Cellar Door" });
    const hits = await matchNames(db, { text: "invented door", kinds: ["place"], viewer: "public", scope: "shown", limit: 10 });
    expect(hits.map((hit) => hit.label)).toContain("Invented Cellar Door");
    expect(hits.map((hit) => hit.label)).not.toContain("Invented Door");
  });

  it("rebuilds the address from the new main name and keeps the old one as a redirect; one undo puts both back", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    const result = await savePlace(cellar.id, (d) => (d.mainNameId = cellar.nameIds[0]));
    expect((await placeRow(cellar.id)).slug).toBe("invented-cellar-door");
    expect(await resolve("/places/invented-door", db)).toEqual({ type: "redirect", status: 301, to: "/places/invented-cellar-door" });
    expect(await resolve("/places/invented-cellar-door", db)).toMatchObject({ type: "record", kind: "Place", id: cellar.id });
    // A reorder under a mark changes neither the main name nor the address.
    await savePlace(cellar.id, (d) => (d.names = [d.names[1], d.names[0]]));
    expect((await placeRow(cellar.id)).slug).toBe("invented-cellar-door");

    const again = await makePlace(["Invented Barn Hall", "Invented Barn"], "invented-barn");
    const marked = await savePlace(again.id, (d) => (d.mainNameId = again.nameIds[0]));
    expect((await placeRow(again.id)).slug).toBe("invented-barn-hall");
    expect((await undoAsAdmin(admin, marked.changesetId)).status).toBe("undone");
    expect(await placeRow(again.id)).toMatchObject({ mainNameId: null, slug: "invented-barn" });
    expect(await resolve("/places/invented-barn", db)).toMatchObject({ type: "record", id: again.id });
    expect(result.status).toBe("saved");
  });

  it("leaves each show with the name it picked; a show with no name of its own takes the main name", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    const early = await addShow({ slug: "1975-03-01", year: 1975, month: 3, day: 1, placeId: cellar.id });
    const late = await addShow({ slug: "1981-03-01", year: 1981, month: 3, day: 1, placeId: cellar.id });
    await db.show.update({ where: { id: early }, data: { placeNameId: cellar.nameIds[0] } });
    await db.show.update({ where: { id: late }, data: { placeNameId: cellar.nameIds[1] } });
    const unnamed = await addShow({ slug: "1978-03-01", year: 1978, month: 3, day: 1, placeId: cellar.id });
    await savePlace(cellar.id, (d) => (d.mainNameId = cellar.nameIds[0]));

    const page = (await getPublicPlacePage("invented-cellar-door", db))!;
    expect(page.name).toBe("Invented Cellar Door");
    const nameOf = new Map((await getPublicPlaceShows(page, {}, db)).list.shows.rows.map((card) => [card.id, card.placeName]));
    expect([nameOf.get(early), nameOf.get(late), nameOf.get(unnamed)]).toEqual(["Invented Cellar Door", "Invented Door", "Invented Cellar Door"]);
    // When each name was in use: the unnamed show counts under the main name, the 1981 show under its own.
    expect(page.names.map((n) => [n.name, n.main, n.shows])).toEqual([["Invented Cellar Door", true, 2], ["Invented Door", false, 1]]);
    expect((await getPlaceEditData(cellar.id))!.namesUsed.map((u) => [u.shows, u.unnamed])).toEqual([[2, 1], [1, 0]]);
  });

  it("is the name a new show gets, and the name a show moved to the place gets", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    await db.$transaction(async (tx) => {
      expect(await fillPlaceName(tx, "Show", undefined, { placeId: cellar.id })).toEqual({ placeId: cellar.id, placeNameId: cellar.nameIds[1] });
    });
    await savePlace(cellar.id, (d) => (d.mainNameId = cellar.nameIds[0]));
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const made = await save([{ op: "create", type: "Show", fields: { showTypeId, dateYear: 1982, placeId: cellar.id } }]);
    if (made.status !== "saved") throw new Error(JSON.stringify(made));
    expect((await db.show.findFirstOrThrow({ where: { dateYear: 1982 } })).placeNameId).toBe(cellar.nameIds[0]);
  });

  it("refuses a main name of another place, in words, and writes nothing", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    const barn = await makePlace(["Invented Barn"], "invented-barn");
    const row = await placeRow(cellar.id);
    await expect(save([{ op: "update", type: "Place", id: cellar.id, rev: row.rev, fields: { mainNameId: barn.nameIds[0] } }])).rejects.toThrow(
      `Place ${cellar.id} has the name "Invented Barn" of place ${barn.id} as its main name: choose one of its own names.`,
    );
    expect(await placeRow(cellar.id)).toMatchObject({ mainNameId: null, slug: "invented-door" });
    expect(await db.changeset.count()).toBe(0);
  });

  it("refuses to delete the main name, but deletes the place with its names and its mark, and one undo brings them back", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    await savePlace(cellar.id, (d) => (d.mainNameId = cellar.nameIds[0]));
    const name = await db.placeName.findUniqueOrThrow({ where: { id: cellar.nameIds[0] } });
    await expect(save([{ op: "delete", type: "PlaceName", id: name.id, rev: name.rev, withParts: true }])).rejects.toThrow();
    expect(await db.placeName.count({ where: { placeId: cellar.id } })).toBe(2);

    const place = await placeRow(cellar.id);
    const gone = await save([{ op: "delete", type: "Place", id: cellar.id, rev: place.rev, withParts: true }]);
    if (gone.status !== "saved") throw new Error(JSON.stringify(gone));
    expect(await db.place.count({ where: { id: cellar.id } })).toBe(0);
    expect(await db.placeName.count({ where: { placeId: cellar.id } })).toBe(0);
    expect((await undoAsAdmin(admin, gone.changesetId)).status).toBe("undone");
    expect(await placeRow(cellar.id)).toMatchObject({ mainNameId: cellar.nameIds[0], slug: "invented-cellar-door" });
    expect(await db.placeName.count({ where: { placeId: cellar.id } })).toBe(2);
  });
});

describe("a place's main name, through the agent's tools", () => {
  it("previews a main-name change without writing it, then applies it: the address follows and the old one redirects", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    const row = await placeRow(cellar.id);
    const edits: ParsedEdit[] = [{ op: "update", type: "Place", id: cellar.id, rev: row.rev, fields: { mainNameId: cellar.nameIds[0] } }];
    const preview = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits });
    expect(preview.token).toMatch(/^suprev_/);
    expect(await placeRow(cellar.id)).toMatchObject({ mainNameId: null, slug: "invented-door" });

    const applied = await applyChanges(agentId, preview.token as string);
    expect(applied.ok).toBe(true);
    expect(await placeRow(cellar.id)).toMatchObject({ mainNameId: cellar.nameIds[0], slug: "invented-cellar-door" });
    expect(await resolve("/places/invented-door", db)).toEqual({ type: "redirect", status: 301, to: "/places/invented-cellar-door" });
  });

  it("refuses an agent's main name of another place in the preview", async () => {
    const cellar = await makePlace(["Invented Cellar Door", "Invented Door"], "invented-door");
    const barn = await makePlace(["Invented Barn"], "invented-barn");
    const row = await placeRow(cellar.id);
    await expect(previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [{ op: "update", type: "Place", id: cellar.id, rev: row.rev, fields: { mainNameId: barn.nameIds[0] } }] })).rejects.toThrow(/choose one of its own names/);
  });
});
