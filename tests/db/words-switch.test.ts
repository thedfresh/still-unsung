import { beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { versionLyrics } from "@/lib/data/picker";
import { passageState } from "@/lib/data/progress/rules";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { movedInShowDraft } from "@/lib/drafts/joined";
import { countedChanges } from "@/lib/order/row-changes";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { patchValues } from "@/lib/shows/draft-details";
import { placeSwitches, setPlaceState } from "@/lib/shows/draft-words-switch";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity } from "../support/show-builder";

// HSA-534: the words-sung switch of the segment panel. Each state saves through the shared save and
// reads back as item 190 says: Sung is a portion entry, Not heard an entry marked `notHeard`, Not
// sung no entry. The "Cut at the start" and "Gaps" chips of the same panel save too. Invented data only.

const db = getPrisma();
let admin: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

/** A work whose standard version sings verse 1, the chorus and verse 2. */
async function lyricWork() {
  const id = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Words Song", workKindId: (await db.workKind.findFirstOrThrow()).id } })).id;
  const version = (await db.version.create({ data: { id: await entity("VERSION"), workId: id, name: "Standard version" } })).id;
  await db.work.update({ where: { id }, data: { displayVersionId: version } });
  const passage = async (label: string, role: "VERSE" | "CHORUS") => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId: id, label, role } })).id;
  const passages = [await passage("Verse 1", "VERSE"), await passage("Chorus", "CHORUS"), await passage("Verse 2", "VERSE")];
  for (const [i, passageId] of passages.entries()) await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: version, position: i + 1, passageId, wording: `invented line ${i + 1}` } });
  return { id, version, passages };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});

describe("the words-sung switch (HSA-534)", () => {
  it("saves Sung, Not heard and Not sung, and reads each back as item 190 says", async () => {
    const work = await lyricWork();
    const showId = await addShow({ slug: "invented-words-show", year: 1982, month: 6, day: 7 });
    const setId = await addSet(showId, (await db.setType.findFirstOrThrow()).id, 1);
    const segmentId = await addSegment(setId, "a", { workId: work.id });
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: work.version } });
    const { places } = await versionLyrics(work.version, db);
    expect(places.map((place) => place.label)).toEqual(["Verse 1", "Chorus", "Verse 2"]);

    const key = `seg-${segmentId}`;
    /** Open the stored show, set one place, save the change, and read the stored portion back. */
    const save = async (at: number, state: "sung" | "notHeard" | "notSung") => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const changed: DraftDoc = setPlaceState(base, key, places, at, state);
      const changes = buildChanges(base, changed, data.setTypes, null, [], data.instruments);
      // One change for the save bar; the save may also renumber the entries after a new one.
      expect(countedChanges(changes, movedInShowDraft({ base, work: changed })).count).toBe(1);
      const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((change) => change.key))), evidence: { ownKnowledge: true } }, asAdmin);
      expect(result.status, JSON.stringify(result)).toBe("saved");
      const stored = await db.portionEntry.findMany({ where: { segmentId }, orderBy: { position: "asc" }, select: { passageId: true, notHeard: true } });
      const reread = draftOfData((await getShowEditData(showId))!);
      return { stored, switches: placeSwitches(reread.sets[0].segments[0], places)!.map((one) => one.state) };
    };

    const sung = await save(2, "sung");
    expect(sung.stored).toEqual([{ passageId: work.passages[2], notHeard: false }]);
    expect(sung.switches).toEqual(["notSung", "notSung", "sung"]);
    // Verse 1 goes before verse 2, in the version's order.
    const first = await save(0, "notHeard");
    expect(first.stored).toEqual([
      { passageId: work.passages[0], notHeard: true },
      { passageId: work.passages[2], notHeard: false },
    ]);
    expect(first.switches).toEqual(["notHeard", "notSung", "sung"]);
    // The shared rule reads the same states from the stored portion.
    expect(work.passages.map((passageId) => passageState({ portion: first.stored }, { passageId }))).toEqual(["notHeard", "notSung", "sung"]);
    const notSung = await save(2, "notSung");
    expect(notSung.stored).toEqual([{ passageId: work.passages[0], notHeard: true }]);
    expect(notSung.switches).toEqual(["notHeard", "notSung", "notSung"]);
  });
});

describe("the Cut at the start and Gaps chips (HSA-534)", () => {
  it("save on, then off again, as one change of the row", async () => {
    const showId = await addShow({ slug: "invented-chips-show", year: 1983, month: 3, day: 4 });
    const setId = await addSet(showId, (await db.setType.findFirstOrThrow()).id, 1);
    const segmentId = await addSegment(setId, "a", { workId: (await lyricWork()).id });
    const stored = () => db.segment.findUniqueOrThrow({ where: { id: segmentId }, select: { cutAtStart: true, cutAtEnd: true, hasGaps: true } });
    /** Open the stored show, tap both chips (`patchValues`, as the chips do), and save through the shared save. */
    const tap = async (on: boolean) => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const set = base.sets[0];
      const rowKey = set.segments[0].key;
      const work = patchValues(patchValues(base, set.key, rowKey, { cutAtStart: on }), set.key, rowKey, { hasGaps: on });
      const changes = buildChanges(base, work, data.setTypes, null, [], data.instruments);
      expect(changes.map((one) => one.key)).toEqual([rowKey]);
      const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((one) => one.key))), evidence: { ownKnowledge: true } }, asAdmin);
      expect(result.status, JSON.stringify(result)).toBe("saved");
    };
    expect(await stored()).toEqual({ cutAtStart: false, cutAtEnd: false, hasGaps: false });
    await tap(true);
    expect(await stored()).toEqual({ cutAtStart: true, cutAtEnd: false, hasGaps: true });
    await tap(false);
    expect(await stored()).toEqual({ cutAtStart: false, cutAtEnd: false, hasGaps: false });
  });
});
