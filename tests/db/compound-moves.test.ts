import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { previewChanges } from "@/lib/data/changes/preview";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { buildActionEdits, type CompoundAction } from "@/lib/data/compound/actions";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
const own = { ownKnowledge: true };

type Kind = Parameters<typeof db.entity.create>[0]["data"]["kind"];
const entity = async (kind: Kind): Promise<number> => (await db.entity.create({ data: { kind } })).id;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});
afterAll(async () => {
  await db.$disconnect();
});

const typeId = async (name: string) => (await db.setType.findFirstOrThrow({ where: { name } })).id;

/**
 * One show with a main set of four segments (a to d: a runs into b, b into c), a second set (the
 * encore) of two (e and f), and a lineup row on the encore.
 */
async function build() {
  const showId = await entity("SHOW");
  await db.show.create({ data: { id: showId, dateYear: 1978, dateMonth: 7, dateDay: 19, slug: "1978-07-19", orderOnDate: 1, showTypeId: await showTypeId() } });
  const mainId = await entity("SET");
  await db.set.create({ data: { id: mainId, showId, position: 1, setTypeId: await typeId("Set") } });
  const encoreId = await entity("SET");
  await db.set.create({ data: { id: encoreId, showId, position: 2, setTypeId: await typeId("Encore") } });
  const seg: Record<string, number> = {};
  for (const [name, setId, sortKey, joinsNext] of [
    ["a", mainId, "a", "RUNS_INTO"],
    ["b", mainId, "b", "RUNS_INTO"],
    ["c", mainId, "c", "STOPS"],
    ["d", mainId, "d", "STOPS"],
    ["e", encoreId, "a", "RUNS_INTO"],
    ["f", encoreId, "b", "STOPS"],
  ] as const) {
    const id = await entity("SEGMENT");
    await db.segment.create({ data: { id, setId, sortKey, joinsNext, delivery: "SPOKEN", summary: `Invented ${name}.` } });
    seg[name] = id;
  }
  const personId = await entity("PERSON");
  await db.person.create({ data: { id: personId, name: "Invented Bob", key: "invented-bob" } });
  const lineupId = await entity("LINEUP_ENTRY");
  await db.lineupEntry.create({ data: { id: lineupId, setId: encoreId, personId } });
  return { showId, mainId, encoreId, seg, lineupId };
}

/** Make the edits of one action and save them as one change. */
async function act(action: CompoundAction): Promise<number> {
  const edits = await buildActionEdits(action);
  const result = await saveAdminChanges({ evidence: own, edits }, async () => admin);
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

/** The segments of a set by name, in reading order (sort key, as the database sorts). */
async function order(setId: number, names: Record<string, number>): Promise<string[]> {
  const rows = await db.segment.findMany({ where: { setId }, orderBy: [{ sortKey: "asc" }, { id: "asc" }] });
  const byId = new Map(Object.entries(names).map(([name, id]) => [id, name]));
  return rows.map((row) => byId.get(row.id) as string);
}

async function snapshot() {
  const strip = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  return {
    sets: strip(await db.set.findMany({ orderBy: { id: "asc" } })),
    segments: strip(await db.segment.findMany({ orderBy: { id: "asc" } })),
    lineup: strip(await db.lineupEntry.findMany({ orderBy: { id: "asc" } })),
    entities: await db.entity.findMany({ orderBy: { id: "asc" }, select: { id: true, kind: true } }),
  };
}

/** Sort keys inside each set are distinct (save rule 11) and sort in the order shown. */
async function keysAreValid(): Promise<boolean> {
  for (const set of await db.set.findMany()) {
    const keys = (await db.segment.findMany({ where: { setId: set.id }, select: { sortKey: true } })).map((s) => s.sortKey);
    if (new Set(keys).size !== keys.length) return false;
  }
  return true;
}

describe("move segments", () => {
  it("moves segments between neighbours, keeps their order, and gives every set distinct sort keys", async () => {
    const t = await build();
    const before = await snapshot();
    const changesetId = await act({ action: "move_segments", segmentIds: [t.seg.d, t.seg.a], setId: t.encoreId, after: t.seg.e });
    // The moved segments keep their reading order (a before d), and sit between e and f.
    expect(await order(t.encoreId, t.seg)).toEqual(["e", "a", "d", "f"]);
    expect(await order(t.mainId, t.seg)).toEqual(["b", "c"]);
    expect(await keysAreValid()).toBe(true);
    // Segments that did not move keep their keys.
    expect((await db.segment.findUniqueOrThrow({ where: { id: t.seg.e } })).sortKey).toBe("a");
    expect((await db.segment.findUniqueOrThrow({ where: { id: t.seg.f } })).sortKey).toBe("b");
    expect(await db.changeset.count({ where: { id: changesetId, status: "APPLIED" } })).toBe(1);

    const undone = await undoAsAdmin(admin, changesetId);
    expect(undone.status).toBe("undone");
    expect(await snapshot()).toEqual(before);
  });

  it("keeps a segue only between two segments that still follow each other", async () => {
    const t = await build();
    // Take b out of the chain a, b, c. a runs into b: now a is followed by c, so its segue stops.
    await act({ action: "move_segments", segmentIds: [t.seg.b], setId: t.mainId, after: t.seg.d });
    expect(await order(t.mainId, t.seg)).toEqual(["a", "c", "d", "b"]);
    const joins = Object.fromEntries(await Promise.all(Object.entries(t.seg).map(async ([name, id]) => [name, (await db.segment.findUniqueOrThrow({ where: { id } })).joinsNext])));
    expect(joins.a).toBe("STOPS");
    expect(joins.b).toBe("STOPS");
    // e still runs into f: nothing changed there.
    expect(joins.e).toBe("RUNS_INTO");
  });

  it("moves a whole set's worth to the end, and refuses a place beside a moved segment", async () => {
    const t = await build();
    await act({ action: "move_segments", segmentIds: [t.seg.a, t.seg.b], setId: t.encoreId });
    expect(await order(t.encoreId, t.seg)).toEqual(["e", "f", "a", "b"]);
    await expect(buildActionEdits({ action: "move_segments", segmentIds: [t.seg.e], setId: t.encoreId, before: t.seg.e })).rejects.toThrow(/stays|moved/);
    await expect(buildActionEdits({ action: "move_segments", segmentIds: [t.seg.c], setId: t.encoreId, after: t.seg.d })).rejects.toThrow(/not in set/);
  });
});

describe("split and join sets", () => {
  it("splits a set before a segment into a new set, with the numbering, the keys and the segues kept right", async () => {
    const t = await build();
    const before = await snapshot();
    const changesetId = await act({ action: "split_set", setId: t.mainId, beforeSegmentId: t.seg.c });
    const sets = await db.set.findMany({ where: { showId: t.showId }, orderBy: { position: "asc" }, include: { setType: true } });
    // The plain "Set" becomes "First set"; the new set is "Second set"; the encore moves down one place.
    expect(sets.map((s) => s.setType.name)).toEqual(["First set", "Second set", "Encore"]);
    expect(sets.map((s) => s.position)).toEqual([1, 2, 3]);
    const created = sets[1];
    expect(await order(t.mainId, t.seg)).toEqual(["a", "b"]);
    expect(await order(created.id, t.seg)).toEqual(["c", "d"]);
    // The moved segments keep their sort keys.
    expect((await db.segment.findUniqueOrThrow({ where: { id: t.seg.c } })).sortKey).toBe("c");
    // b ran into c across the break: the segue stops.
    expect((await db.segment.findUniqueOrThrow({ where: { id: t.seg.b } })).joinsNext).toBe("STOPS");
    expect((await db.segment.findUniqueOrThrow({ where: { id: t.seg.a } })).joinsNext).toBe("RUNS_INTO");
    expect(await keysAreValid()).toBe(true);

    // One undo reverses the whole split.
    expect((await undoAsAdmin(admin, changesetId)).status).toBe("undone");
    expect(await snapshot()).toEqual(before);
  });

  it("refuses a setbreak before the first segment, and one for a segment of another set", async () => {
    const t = await build();
    await expect(buildActionEdits({ action: "split_set", setId: t.mainId, beforeSegmentId: t.seg.a })).rejects.toThrow(/first segment/);
    await expect(buildActionEdits({ action: "split_set", setId: t.mainId, beforeSegmentId: t.seg.e })).rejects.toThrow(/not in set/);
  });

  it("joins a set with the set above: the segments go to the end in order, and the set goes with its own lineup", async () => {
    const t = await build();
    const before = await snapshot();
    const changesetId = await act({ action: "join_sets", setId: t.encoreId });
    expect(await db.set.findUnique({ where: { id: t.encoreId } })).toBeNull();
    expect(await db.lineupEntry.findUnique({ where: { id: t.lineupId } })).toBeNull();
    expect(await order(t.mainId, t.seg)).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(await keysAreValid()).toBe(true);
    await expect(buildActionEdits({ action: "join_sets", setId: t.mainId })).rejects.toThrow(/no set above/);

    expect((await undoAsAdmin(admin, changesetId)).status).toBe("undone");
    expect(await snapshot()).toEqual(before);
  });

  it("retypes the set that is left, so two sets joined into one are the plain Set", async () => {
    const t = await build();
    await db.set.update({ where: { id: t.mainId }, data: { setTypeId: await typeId("First set") } });
    await db.set.update({ where: { id: t.encoreId }, data: { setTypeId: await typeId("Second set") } });
    await act({ action: "join_sets", setId: t.encoreId });
    expect((await db.set.findUniqueOrThrow({ where: { id: t.mainId }, include: { setType: true } })).setType.name).toBe("Set");
  });

  it("counts a move, split or join as one edit against the agent's cap", async () => {
    const t = await build();
    const row = await addUser({ email: "agent@example.test", role: "AGENT" });
    const agent: CurrentUser = { id: row.id, email: "agent@example.test", name: null, role: "AGENT", via: "token" };
    for (let i = 0; i < 60; i += 1) await db.segment.create({ data: { id: await entity("SEGMENT"), setId: t.mainId, sortKey: `m${String(i).padStart(2, "0")}`, delivery: "SPOKEN", summary: `Invented extra ${i}.` } });
    const edits = await buildActionEdits({ action: "split_set", setId: t.mainId, beforeSegmentId: t.seg.b });
    expect(edits.length).toBeGreaterThan(50);
    expect((await previewChanges(agent, { evidence: own, edits })).warnings.join(" ")).toContain("The limit is 50");
    expect((await previewChanges(agent, { evidence: own, edits, counted: 1 })).warnings).toEqual([]);
  });
});
