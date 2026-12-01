import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { getShowEditData } from "@/lib/data/shows/edit";
import { searchWorkSuggestions } from "@/lib/data/work-suggestions";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf, newKey, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { addSet } from "@/lib/shows/draft-ops";
import { addBlankRow, chooseNewWork, chooseTalk, chooseUnknownSong, pickWork, setSegue, typeTitle } from "@/lib/shows/draft-rows";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let workKindId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

async function makeWork(title: string, extra: { otherNames?: string[]; variants?: string[]; defaultDelivery?: "SUNG_A_CAPPELLA" } = {}) {
  const entity = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: entity.id, title, workKindId, otherNames: extra.otherNames ?? [], defaultDelivery: extra.defaultDelivery } });
  if (extra.variants?.length) {
    const version = await db.entity.create({ data: { kind: "VERSION" } });
    await db.version.create({ data: { id: version.id, workId: entity.id, name: "Studio" } });
    for (const name of extra.variants) {
      const variant = await db.entity.create({ data: { kind: "VARIANT" } });
      await db.variant.create({ data: { id: variant.id, versionId: version.id, name } });
    }
  }
  return entity.id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1980, dateMonth: 2, dateDay: 4 } });
  showId = show.id;
  workKindId = (await db.workKind.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("work suggestions", () => {
  it("orders exact, then starts-with, then contains, at most six", async () => {
    await makeWork("Dark Star Reprise");
    await makeWork("The Dark Star");
    await makeWork("Dark Star");
    const found = await searchWorkSuggestions("dark star");
    expect(found.map((w) => w.label)).toEqual(["Dark Star", "Dark Star Reprise", "The Dark Star"]);
    expect(found.map((w) => w.exact)).toEqual([true, false, false]);
    for (let i = 0; i < 8; i += 1) await makeWork(`Many Song ${i}`);
    expect(await searchWorkSuggestions("many")).toHaveLength(6);
  });

  it("matches other names and variants, and ignores accents, ampersands and punctuation", async () => {
    await makeWork("Rock & Roll Cafe", { otherNames: ["R&R Café"] });
    await makeWork("Plain Title", { variants: ["Acoustic Mühle"], defaultDelivery: "SUNG_A_CAPPELLA" });
    expect((await searchWorkSuggestions("rock roll cafe")).map((w) => w.label)).toEqual(["Rock & Roll Cafe"]);
    const byOther = await searchWorkSuggestions("r&r cafe");
    expect(byOther).toMatchObject([{ label: "Rock & Roll Cafe", exact: true, hint: "Also called: R&R Café" }]);
    const byVariant = await searchWorkSuggestions("muhle");
    expect(byVariant).toMatchObject([{ label: "Plain Title", defaultDelivery: "SUNG_A_CAPPELLA", hint: "Also called: Acoustic Mühle" }]);
    expect(await searchWorkSuggestions("")).toEqual([]);
    expect(await searchWorkSuggestions("&&")).toEqual([]);
    expect(await searchWorkSuggestions("no such song")).toEqual([]);
  });

  it("reads an underscore, percent sign or quote as plain text", async () => {
    await makeWork("100% Pure_Love's");
    expect(await searchWorkSuggestions("100% pure_love's")).toHaveLength(1);
    expect(await searchWorkSuggestions("%")).toEqual([]);
  });
});

describe("saving typed rows", () => {
  const load = async () => (await getShowEditData(showId))!;

  it("saves a picked work, a new work, talk and an unknown song as one changeset", async () => {
    const known = await makeWork("Known Song");
    const stored = await load();
    expect(stored.defaultWorkKindId).not.toBeNull();
    let doc: DraftDoc = addSet(draftOfData(stored), stored.setTypes[0].id);
    const set = doc.sets[0].key;
    const keys: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      keys.push(newKey(doc, "seg").key);
      doc = addBlankRow(doc, set, { kind: "end" });
    }
    doc = setSegue(pickWork(typeTitle(doc, set, keys[0], "Known"), set, keys[0], { id: known, label: "Known Song", defaultDelivery: null }), set, keys[0], true);
    doc = chooseNewWork(typeTitle(doc, set, keys[1], "Brand New Tune"), set, keys[1]);
    doc = chooseTalk(typeTitle(doc, set, keys[2], "Chat about the tape"), set, keys[2]);
    doc = chooseUnknownSong(typeTitle(doc, set, keys[3], "Blues no one knows"), set, keys[3]);
    const changes = buildChanges(draftOfData(stored), doc, stored.setTypes, stored.defaultWorkKindId);
    expect(changes.find((c) => c.error)).toBeUndefined();
    const before = await db.changeset.count();
    const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: { ownKnowledge: true } }, asAdmin);
    expect(result.status, JSON.stringify(result)).toBe("saved");
    expect(await db.changeset.count()).toBe(before + 1);

    const segments = await db.segment.findMany({ where: { set: { showId } }, orderBy: { sortKey: "asc" }, include: { work: true } });
    expect(segments).toHaveLength(4);
    expect(segments[0]).toMatchObject({ workId: known, joinsNext: "RUNS_INTO" });
    expect(segments[1].work).toMatchObject({ title: "Brand New Tune", workKindId: stored.defaultWorkKindId });
    expect(segments[2]).toMatchObject({ workId: null, delivery: "SPOKEN", summary: "Chat about the tape" });
    expect(segments[3]).toMatchObject({ workId: null, delivery: null, summary: "Blues no one knows" });
    expect(await db.work.count({ where: { title: "Brand New Tune" } })).toBe(1);

    // The page reads the saved rows back as plain rows with a work, talk and an unknown song.
    const after = await load();
    expect(after.sets[0].segments.map((s) => s.workTitle)).toEqual(["Known Song", "Brand New Tune", null, null]);
  });
});
