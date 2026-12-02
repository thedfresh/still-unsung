import { beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isPublicSql } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, row, songWorkKind } from "../support/show-builder";

// The one visibility definition (HSA-269): the views of migration 20261202120000_record_visibility.
// A record is public when its own flag is true and the record it sits inside is public too.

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

  // Lineup entries on a show, a set and a segment, and a band membership with none.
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

async function shown(): Promise<Map<number, boolean>> {
  const rows = await db.recordVisibility.findMany({ select: { id: true, isPublic: true } });
  return new Map(rows.map((one) => [one.id, one.isPublic]));
}

describe("the visibility view", () => {
  it("makes a record private through its parent", async () => {
    const view = await shown();
    const of = (names: string[]) => names.map((name) => [name, view.get(ids[name])]);
    const pub = ["show", "set", "top", "publicChild", "renditionPublic", "lineupShow", "lineupPublicSegment", "place", "placeName", "work"];
    const priv = [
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
    expect(of(pub)).toEqual(pub.map((name) => [name, true]));
    expect(of(priv)).toEqual(priv.map((name) => [name, false]));
  });

  it("has one row per record, and the set, segment and lineup views agree with it", async () => {
    const view = await shown();
    expect(view.size).toBe(await db.entity.count());
    for (const name of ["set_visibility", "segment_visibility", "lineup_entry_visibility"]) {
      const rows = await query<{ id: number; isPublic: boolean }>(`SELECT id, "isPublic" FROM ${name}`);
      expect(rows.length, name).toBeGreaterThan(0);
      for (const one of rows) expect([name, one.id, one.isPublic]).toEqual([name, one.id, view.get(one.id)]);
    }
  });

  it("gives the same answer in raw SQL, for any record and with a kind's own view", async () => {
    const segments = await db.$queryRaw<{ id: number; anyKind: boolean; segmentView: boolean }[]>(Prisma.sql`
      SELECT seg.id, ${isPublicSql("seg.id")} AS "anyKind", ${isPublicSql("seg.id", "segment")} AS "segmentView"
      FROM segments seg`);
    const view = await shown();
    for (const one of segments) expect([one.id, one.anyKind, one.segmentView]).toEqual([one.id, view.get(one.id), view.get(one.id)]);
  });

  it("refuses anything but a column reference", () => {
    expect(() => isPublicSql("seg.id; DROP TABLE shows")).toThrow();
    expect(() => isPublicSql('le."bandId"')).not.toThrow();
  });
});
