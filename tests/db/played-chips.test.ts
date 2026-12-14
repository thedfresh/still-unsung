import { beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { patchValues } from "@/lib/shows/draft-details";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity } from "../support/show-builder";

// HSA-534: the "Cut at the start" and "Gaps" chips of the "How it was played" card. Each tap sets the
// value in the show's draft (`patchValues`, as the chips do); the shared save stores it. Invented data only.

const db = getPrisma();
let admin: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});

/** Open the stored show, change its one row with `change`, and save it through the shared save. */
async function saveRow(showId: number, change: (doc: DraftDoc, setKey: string, rowKey: string) => DraftDoc) {
  const data = (await getShowEditData(showId))!;
  const base = draftOfData(data);
  const set = base.sets[0];
  const changes = buildChanges(base, change(base, set.key, set.segments[0].key), data.setTypes, null, [], data.instruments);
  // The two chips of one row are one change, of that row only.
  expect(changes.map((one) => one.key)).toEqual([set.segments[0].key]);
  const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((one) => one.key))), evidence: { ownKnowledge: true } }, asAdmin);
  expect(result.status, JSON.stringify(result)).toBe("saved");
}

describe("the Cut at the start and Gaps chips (HSA-534)", () => {
  it("save on, then off again", async () => {
    const showId = await addShow({ slug: "invented-chips-show", year: 1983, month: 3, day: 4 });
    const setId = await addSet(showId, (await db.setType.findFirstOrThrow()).id, 1);
    const workId = await entity("WORK");
    await db.work.create({ data: { id: workId, title: "Invented Cut Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    const segmentId = await addSegment(setId, "a", { workId });
    const stored = async () => db.segment.findUniqueOrThrow({ where: { id: segmentId }, select: { cutAtStart: true, cutAtEnd: true, hasGaps: true } });
    expect(await stored()).toEqual({ cutAtStart: false, cutAtEnd: false, hasGaps: false });

    await saveRow(showId, (doc, setKey, rowKey) => patchValues(patchValues(doc, setKey, rowKey, { cutAtStart: true }), setKey, rowKey, { hasGaps: true }));
    expect(await stored()).toEqual({ cutAtStart: true, cutAtEnd: false, hasGaps: true });

    await saveRow(showId, (doc, setKey, rowKey) => patchValues(patchValues(doc, setKey, rowKey, { cutAtStart: false }), setKey, rowKey, { hasGaps: false }));
    expect(await stored()).toEqual({ cutAtStart: false, cutAtEnd: false, hasGaps: false });
  });
});
