import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { loadPublicSegments, loadPublicSegmentsBatched } from "@/lib/data/public/show-queries";
import { seedRealisticArchive } from "../support/realistic-seed";
import { seedPublicBands } from "../support/public-band-seed";
import { seedPublicShow } from "../support/public-show-seed";
import { resetDatabase } from "../support/reset-database";

// The batched read of the segments (HSA-440) must give the rows of the one-query read.

const db = getPrisma();

/** Rows as JSON, without the segment ID the batched vocal entries carry. */
const plainRows = (rows: Awaited<ReturnType<typeof loadPublicSegmentsBatched>>) =>
  JSON.parse(JSON.stringify(rows.map((row) => ({ ...row, vocals: row.vocals.map((vocal) => ({ ...vocal, segmentId: undefined })) }))));

beforeAll(async () => {
  await resetDatabase(db);
  await seedRealisticArchive();
}, 180_000);

describe("loadPublicSegmentsBatched", () => {
  it("returns the same rows as loadPublicSegments, for every set of the generated archive", async () => {
    const setIds = (await db.set.findMany({ select: { id: true } })).map((set) => set.id);
    const joined = await loadPublicSegments(db, setIds);
    const batched = await loadPublicSegmentsBatched(db, setIds);
    expect(joined.length).toBeGreaterThan(1000);
    // The batched rows carry the segment ID on a vocal entry; the joined rows do not.
    expect(plainRows(batched)).toEqual(JSON.parse(JSON.stringify(joined)));
  }, 120_000);

  it("reads nothing for no sets", async () => {
    expect(await loadPublicSegmentsBatched(db, [])).toEqual([]);
  });

  it("joins vocals, tune-from works, delivered-by singers and default singers like loadPublicSegments", async () => {
    await resetDatabase(db);
    const show = await seedPublicShow();
    await seedPublicBands();
    const entity = async (kind: "PERSON" | "WORK_SINGER", isPublic = true) => (await db.entity.create({ data: { kind, isPublic } })).id;
    const person = async (name: string, isPublic: boolean) => {
      const id = await entity("PERSON", isPublic);
      await db.person.create({ data: { id, name, key: `${name.toLowerCase().replace(/\W+/g, "-")}-${id}` } });
      return id;
    };
    const segments = await db.segment.findMany({ where: { set: { showId: show.showId }, entity: { isPublic: true }, workId: { not: null } }, orderBy: { id: "asc" }, select: { id: true, workId: true } });
    // One public and one private delivered-by singer, on two segments with works.
    const withWork = segments;
    await db.segment.update({ where: { id: withWork[1].id }, data: { deliveredById: await person("Invented Deliverer", true) } });
    await db.segment.update({ where: { id: withWork[2].id }, data: { deliveredById: await person("Invented Private Deliverer", false) } });
    // One default singer of a work.
    await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: withWork[0].workId!, personId: await person("Invented Default Singer", true) } });

    const setIds = (await db.set.findMany({ select: { id: true } })).map((set) => set.id);
    const joined = await loadPublicSegments(db, setIds);
    const batched = await loadPublicSegmentsBatched(db, setIds);
    // The data reaches the in-memory joins: a guest and a harmony vocal, a tune-from work, both singers, a default singer.
    expect(joined.some((row) => row.vocals.some((vocal) => vocal.role === "HARMONY" && vocal.passage !== null))).toBe(true);
    expect(joined.some((row) => row.vocals.length > 0 && row.vocals.some((vocal) => vocal.passage === null))).toBe(true);
    expect(joined.some((row) => row.tuneFromWork !== null)).toBe(true);
    expect(joined.filter((row) => row.deliveredBy !== null).length).toBeGreaterThanOrEqual(2);
    expect(joined.some((row) => (row.work?.defaultSingers.length ?? 0) > 0)).toBe(true);
    expect(plainRows(batched)).toEqual(JSON.parse(JSON.stringify(joined)));
  }, 120_000);
});
