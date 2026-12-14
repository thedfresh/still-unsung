import { beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { getPublicShow } from "@/lib/data/public/show";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { toggleSegue } from "@/lib/shows/draft-rows";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow } from "../support/show-builder";

// HSA-533: the segue switch of a setlist row. One tap sets "runs into the next segment" in the
// show's draft; the save stores it, and the public setlist joins the two songs with ">".
// Invented data only.

const db = getPrisma();
let admin: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

async function work(title: string): Promise<number> {
  const entity = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: entity.id, title, workKindId: (await db.workKind.findFirstOrThrow()).id } });
  return entity.id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});

describe("the segue switch (HSA-533)", () => {
  it("saves the switched row as one change, and the public setlist joins it to the next song with >", async () => {
    const showId = await addShow({ slug: "invented-segue-show", year: 1981, month: 4, day: 5 });
    const setId = await addSet(showId, (await db.setType.findFirstOrThrow()).id, 1);
    await addSegment(setId, "a", { workId: await work("Invented First Song") });
    await addSegment(setId, "b", { workId: await work("Invented Second Song") });

    const before = buildShowSetlist((await getPublicShow("invented-segue-show", db))!.sets);
    expect(before.sets[0].line.map((entry) => entry.joinsNext)).toEqual([false, false]);

    const data = (await getShowEditData(showId))!;
    const base = draftOfData(data);
    const set = base.sets[0];
    const switched = toggleSegue(base, set.key, set.segments[0].key);
    const changes = buildChanges(base, switched, data.setTypes, null, [], data.instruments);
    // One tap is one change, of that row only.
    expect(changes.map((change) => change.key)).toEqual([set.segments[0].key]);
    const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((change) => change.key))), evidence: { ownKnowledge: true } }, asAdmin);
    expect(result.status, JSON.stringify(result)).toBe("saved");

    expect((await db.segment.findMany({ where: { setId }, orderBy: { sortKey: "asc" } })).map((row) => row.joinsNext)).toEqual(["RUNS_INTO", "STOPS"]);
    const after = buildShowSetlist((await getPublicShow("invented-segue-show", db))!.sets);
    // The first song runs into the second: the line draws ">" after it (`Separator` in setlist-view.tsx).
    expect(after.sets[0].line.map((entry) => entry.joinsNext)).toEqual([true, false]);
  });
});
