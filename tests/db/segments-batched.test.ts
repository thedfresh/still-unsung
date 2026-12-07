import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { loadPublicSegments, loadPublicSegmentsBatched } from "@/lib/data/public/show-queries";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";

// The batched read of the segments (HSA-440) must give the rows of the one-query read.

const db = getPrisma();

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
    const plain = batched.map((row) => ({ ...row, vocals: row.vocals.map((vocal) => ({ ...vocal, segmentId: undefined })) }));
    expect(JSON.parse(JSON.stringify(plain))).toEqual(JSON.parse(JSON.stringify(joined)));
  }, 120_000);

  it("reads nothing for no sets", async () => {
    expect(await loadPublicSegmentsBatched(db, [])).toEqual([]);
  });
});
