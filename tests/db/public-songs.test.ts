import { beforeEach, describe, expect, it } from "vitest";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { seedPublicSongs, type PublicSongFixture } from "../support/public-song-seed";

const db = getPrisma();

let fixture: PublicSongFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicSongs();
});


async function mainPage() {
  const work = await getPublicWorkPage(fixture.slugs.main, db);
  expect(work).not.toBeNull();
  return work!;
}

describe("every time played (A3.3) and the counting rules (item 80)", () => {
  it("counts once per show; partials count; fragments, soundchecks, private shows and records on air do not", async () => {
    const plays = await getPublicWorkPerformances((await mainPage()).id, 1, db);
    expect(plays.total).toBe(2);
    expect(plays.rows.map((row) => row.show.slug)).toEqual([fixture.showSlugs[0], fixture.showSlugs[3]]);
    expect(plays.first?.slug).toBe(fixture.showSlugs[0]);
    expect(plays.last?.slug).toBe(fixture.showSlugs[3]);
  });
});
