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
    const plays = await getPublicWorkPerformances((await mainPage()).id, {}, db);
    expect(plays.total).toBe(2);
    expect(plays.rows.map((row) => row.show.slug)).toEqual([fixture.showSlugs[0], fixture.showSlugs[3]]);
    expect(plays.first?.slug).toBe(fixture.showSlugs[0]);
    expect(plays.last?.slug).toBe(fixture.showSlugs[3]);
  });

  it("adds the heard rows by date with the checkbox, each marked, with no gap and no effect on the next gap", async () => {
    const id = (await mainPage()).id;
    const all = await getPublicWorkPerformances(id, { all: true }, db);
    expect(all.rows.map((row) => [row.show.slug, row.kind, row.gap])).toEqual([
      [fixture.showSlugs[0], "played", null],
      [fixture.showSlugs[2], "fragment", null],
      [fixture.showSlugs[3], "played", 2],
      [fixture.showSlugs[4], "soundcheck", null],
    ]);
    expect([all.total, all.heardCount]).toEqual([2, 2]);
  });
});
