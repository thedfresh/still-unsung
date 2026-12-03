import { beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { visibleEntityWhere, visibleSql, visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, row, songWorkKind } from "../support/show-builder";

// The one visibility rule (HSA-290): the table in `src/lib/data/visibility/rules.ts`, read by
// `visibleWhere` (Prisma) and `visibleSql` (raw SQL). A record is public when its own flag is true
// and the record it sits inside is public too. No database view holds the rule.

const db = getPrisma();
const ids: Record<string, number> = {};

beforeAll(async () => {
  await resetDatabase(db);
  const workId = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [workId, "Visibility Song", await songWorkKind()]);
  const setTypeId = await row("set_types", ["name", "displayName"], ["visibility set", ""], false);

  ids.show = await addShow({ slug: "1980-visibility", year: 1980 });
  ids.privateShow = await addShow({ slug: "1981-visibility", year: 1981, isPublic: false });
  ids.set = await addSet(ids.show, setTypeId);
  ids.privateSet = await addSet(ids.show, setTypeId, 2, false);
  ids.setOfPrivateShow = await addSet(ids.privateShow, setTypeId);

  // A chain in the public set: public > private > public > public.
  ids.top = await addSegment(ids.set, "a", { workId });
  ids.privateMiddle = await addSegment(ids.set, "b", { workId, parentId: ids.top, isPublic: false });
  ids.belowPrivate = await addSegment(ids.set, "c", { workId, parentId: ids.privateMiddle });
  ids.deepBelowPrivate = await addSegment(ids.set, "d", { workId, parentId: ids.belowPrivate });
  ids.publicChild = await addSegment(ids.set, "e", { workId, parentId: ids.top });
  ids.inPrivateSet = await addSegment(ids.privateSet, "a", { workId });
  ids.inPrivateShow = await addSegment(ids.setOfPrivateShow, "a", { workId });

  // Records that hang from a segment.
  const rendition = async (segmentId: number) => {
    const id = await entity("RENDITION");
    await row("renditions", ["id", "segmentId"], [id, segmentId]);
    return id;
  };
  ids.renditionPublic = await rendition(ids.top);
  ids.renditionBelowPrivate = await rendition(ids.belowPrivate);

  // Lineup entries on a show, a set and a segment.
  const personId = await entity("PERSON");
  await row("people", ["id", "name", "key"], [personId, "Visibility Person", `visibility-${personId}`]);
  const lineup = async (columns: Record<string, number>) => {
    const id = await entity("LINEUP_ENTRY");
    const names = ["id", "personId", ...Object.keys(columns)];
    await row("lineup_entries", names, [id, personId, ...Object.values(columns)]);
    return id;
  };
  ids.lineupShow = await lineup({ showId: ids.show });
  ids.lineupPrivateShow = await lineup({ showId: ids.privateShow });
  ids.lineupPrivateSet = await lineup({ setId: ids.privateSet });
  ids.lineupBelowPrivate = await lineup({ segmentId: ids.belowPrivate });
  ids.lineupPublicSegment = await lineup({ segmentId: ids.publicChild });

  // A private place with a public name; a public place with a public name.
  const place = async (isPublic: boolean) => {
    const id = await entity("PLACE", isPublic);
    await row("places", ["id"], [id]);
    const nameId = await entity("PLACE_NAME");
    await row("place_names", ["id", "placeId", "name", "position"], [nameId, id, `Place ${id}`, 1]);
    return [id, nameId];
  };
  [ids.place, ids.placeName] = await place(true);
  [ids.privatePlace, ids.nameOfPrivatePlace] = await place(false);
  ids.work = workId;
});

const PUBLIC = ["show", "set", "top", "publicChild", "renditionPublic", "lineupShow", "lineupPublicSegment", "place", "placeName", "work"];
const PRIVATE = [
  "privateShow",
  "privateSet",
  "setOfPrivateShow",
  "privateMiddle",
  "belowPrivate",
  "deepBelowPrivate",
  "inPrivateSet",
  "inPrivateShow",
  "renditionBelowPrivate",
  "lineupPrivateShow",
  "lineupPrivateSet",
  "lineupBelowPrivate",
  "privatePlace",
  "nameOfPrivatePlace",
];

/** Each kind with the table it reads and the Prisma reader, so the two forms run the same cases. */
const KINDS = [
  { kind: "show", table: "shows", prisma: (where: object) => db.show.findMany({ where, select: { id: true } }) },
  { kind: "set", table: "sets", prisma: (where: object) => db.set.findMany({ where, select: { id: true } }) },
  { kind: "segment", table: "segments", prisma: (where: object) => db.segment.findMany({ where, select: { id: true } }) },
  { kind: "rendition", table: "renditions", prisma: (where: object) => db.rendition.findMany({ where, select: { id: true } }) },
  { kind: "lineupEntry", table: "lineup_entries", prisma: (where: object) => db.lineupEntry.findMany({ where, select: { id: true } }) },
  { kind: "place", table: "places", prisma: (where: object) => db.place.findMany({ where, select: { id: true } }) },
  { kind: "placeName", table: "place_names", prisma: (where: object) => db.placeName.findMany({ where, select: { id: true } }) },
  { kind: "work", table: "works", prisma: (where: object) => db.work.findMany({ where, select: { id: true } }) },
] as const;

const byName = (found: Set<number>) => (names: string[]) => names.map((name) => [name, found.has(ids[name])]);

describe("visibleWhere and visibleSql", () => {
  for (const { kind, table, prisma } of KINDS) {
    it(`gives the same records for ${kind} in Prisma and in raw SQL`, async () => {
      const fromPrisma = new Set((await prisma(visibleWhere(kind))).map((one) => one.id));
      const fromSql = new Set(
        (await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT t.id FROM ${Prisma.raw(table)} t WHERE ${visibleSql(kind, "t.id")}`)).map((one) => one.id),
      );
      expect([...fromSql].sort()).toEqual([...fromPrisma].sort());
      const all = (await prisma({})).map((one) => one.id);
      for (const id of all) {
        // A record is in the result exactly when it is not in the private list.
        const name = Object.entries(ids).find(([, value]) => value === id)?.[0];
        if (name && [...PUBLIC, ...PRIVATE].includes(name)) expect([name, fromPrisma.has(id)]).toEqual([name, PUBLIC.includes(name)]);
      }
    });
  }

  it("makes a record private through its parent, up the segment chain", async () => {
    const seen = byName(new Set((await db.segment.findMany({ where: visibleWhere("segment"), select: { id: true } })).map((one) => one.id)));
    expect(seen(["top", "publicChild"])).toEqual([["top", true], ["publicChild", true]]);
    expect(seen(["privateMiddle", "belowPrivate", "deepBelowPrivate", "inPrivateSet", "inPrivateShow"]).map(([, shown]) => shown)).toEqual([false, false, false, false, false]);
  });

  it("answers for a reference's target of any kind with visibleEntityWhere", async () => {
    const found = new Set((await db.entity.findMany({ where: visibleEntityWhere(), select: { id: true } })).map((one) => one.id));
    expect(byName(found)(PUBLIC).map(([, shown]) => shown)).toEqual(PUBLIC.map(() => true));
    expect(byName(found)(PRIVATE).map(([, shown]) => shown)).toEqual(PRIVATE.map(() => false));
  });

  it("gives the admin every record", async () => {
    expect(visibleWhere("segment", "admin")).toEqual({});
    expect(await db.segment.count({ where: visibleWhere("segment", "admin") })).toBe(await db.segment.count());
    const sql = await db.$queryRaw<{ total: number }[]>(Prisma.sql`SELECT count(*)::int AS total FROM segments t WHERE ${visibleSql("segment", "t.id", "admin")}`);
    expect(sql[0].total).toBe(await db.segment.count());
  });

  it("refuses anything but a column reference", () => {
    expect(() => visibleSql("segment", "seg.id; DROP TABLE shows")).toThrow();
    expect(() => visibleSql("band", 'le."bandId"')).not.toThrow();
  });

  it("leaves no visibility view or function in the database", async () => {
    const views = await query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.views WHERE table_schema = 'public' AND table_name LIKE '%visibility%'`,
    );
    expect(views).toEqual([]);
    const functions = await query<{ name: string }>(
      `SELECT proname AS name FROM pg_proc WHERE proname IN ('record_parent_is_public', 'segment_chain_is_public')`,
    );
    expect(functions).toEqual([]);
  });
});
