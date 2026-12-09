import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMPORT_ACTOR_EMAIL } from "@/lib/changes/import-actor";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { addedShowIds } from "@/lib/data/changes/added";
import { getPublicHome, RECENT_LIMIT } from "@/lib/data/public/home";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { todayMonthDay } from "@/lib/shows/show-list";
import { seedActors } from "../support/actors";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";

/**
 * The homepage's reads (HSA-387) on invented shows: On this day finds a show on today's month and
 * day in any year; Recently added lists only the shows an applied change created after the import,
 * newest first, never an imported show.
 */
const db = getPrisma();
const today = todayMonthDay();
let fixture: ShowListFixture;
let admin: CurrentUser;
let importer: CurrentUser;

async function createShow(user: CurrentUser, year: number): Promise<{ id: number; changesetId: number }> {
  const fields = { showTypeId: await showTypeId(), dateYear: year, dateMonth: 2, dateDay: 10 };
  const result = await saveAdminChanges({ edits: [{ op: "create", type: "Show", fields }], evidence: { ownKnowledge: true } }, async () => user);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  const { id } = await db.show.findFirstOrThrow({ where: { dateYear: year, dateMonth: 2, dateDay: 10 }, select: { id: true } });
  return { id, changesetId: result.changesetId };
}

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ on: today });
  ({ admin } = await seedActors());
  const row = await addUser({ email: IMPORT_ACTOR_EMAIL, role: "ADMIN" });
  importer = { id: row.id, email: IMPORT_ACTOR_EMAIL, name: null, role: "ADMIN", via: "session" };
});

afterAll(async () => {
  await resetDatabase(db);
});

describe("On this day", () => {
  it("lists an invented show on today's month and day", async () => {
    const home = await getPublicHome(today, db);
    expect(home.today.cards.map((card) => card.slug)).toEqual([fixture.shows[3]]);
    expect(home.today.total).toBe(1);
  });
});

describe("Recently added", () => {
  it("is empty when every show came in with the import", async () => {
    expect(await addedShowIds(RECENT_LIMIT, db)).toEqual([]);
    expect((await getPublicHome(today, db)).recent).toEqual([]);
  });

  it("lists a show an applied change created after the import, newest first; never an imported show or an undone creation", async () => {
    const first = await createShow(admin, 1990);
    const second = await createShow(admin, 1991);
    // The import's own changes (its reviewed actions run as the import's admin user) are not additions.
    const byImport = await createShow(importer, 1992);
    // An undone creation does not count.
    const undone = await createShow(admin, 1993);
    expect((await undoAsAdmin(admin, undone.changesetId)).status).toBe("undone");

    const recent = (await getPublicHome(today, db)).recent;
    expect(recent.map((card) => card.id)).toEqual([second.id, first.id]);
    const imported = await db.show.findMany({ where: { slug: { in: Object.values(fixture.shows) } }, select: { id: true } });
    expect(imported.length).toBeGreaterThan(0);
    for (const { id } of [...imported, byImport]) expect(recent.map((card) => card.id)).not.toContain(id);
  });

  it("does not list an imported show whose delete was undone", async () => {
    const slug = fixture.shows[3];
    // The undo checks the save rules, so the fixture show first gets what a real show has: a place name and a main set of type "Set".
    const found = await db.show.findUniqueOrThrow({ where: { slug }, select: { id: true, placeId: true } });
    if (found.placeId !== null) {
      const name = await db.placeName.findFirstOrThrow({ where: { placeId: found.placeId }, orderBy: { position: "asc" } });
      await db.show.update({ where: { id: found.id }, data: { placeNameId: name.id } });
    }
    const mainType = (await db.setType.findFirst({ where: { name: "Set" } })) ?? (await db.setType.create({ data: { name: "Set", displayName: "Set" } }));
    await db.set.updateMany({ where: { showId: found.id }, data: { setTypeId: mainType.id } });
    const show = await db.show.findUniqueOrThrow({ where: { slug }, select: { id: true, rev: true } });
    const deleted = await saveAdminChanges(
      { edits: [{ op: "delete", type: "Show", id: show.id, rev: show.rev, withParts: true }], evidence: { ownKnowledge: true } },
      async () => admin,
    );
    if (deleted.status !== "saved") throw new Error(`not saved: ${JSON.stringify(deleted)}`);
    const undone = await undoAsAdmin(admin, deleted.changesetId);
    expect(undone).toMatchObject({ status: "undone" });
    expect(await db.show.findUnique({ where: { id: show.id } })).not.toBeNull();
    expect(await addedShowIds(RECENT_LIMIT, db)).not.toContain(show.id);
  });

  it("reads the whole homepage in a fixed number of queries", async () => {
    const counter = queryCounter();
    try {
      counter.reset();
      await getPublicHome(today, counter.client);
      // Logged for the pull request: the queries of one homepage read, with no request cache.
      console.info(`homepage read: ${counter.count()} queries`);
      // 21 today: the shows on this day, the shows index and the recently added cards, each a fixed set.
      expect(counter.count()).toBeLessThanOrEqual(24);
    } finally {
      await counter.client.$disconnect();
    }
  });
});
