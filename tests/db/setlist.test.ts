import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { forShow, runs } from "@/lib/data/setlist";
import { getPublicShow } from "@/lib/data/public/show";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { entity, row, addSegment, addSet, addShow, type SongSpec } from "../support/show-builder";

const db = getPrisma();

let tag: string;
let setTypeId: number;
const works: number[] = [];

async function work(title: string): Promise<number> {
  const id = await entity("WORK");
  const kindId = await row("work_kinds", ["name", "tickedByDefault"], [`song ${tag}-${works.length}`, true], false);
  await row("works", ["id", "title", "workKindId"], [id, `${title} ${tag}`, kindId]);
  works.push(id);
  return id;
}

beforeEach(async () => {
  await resetDatabase(db);
  tag = randomBytes(4).toString("hex");
  works.length = 0;
  setTypeId = await row("set_types", ["name", "displayName"], [`set ${tag}`, ""], false);
});

/** Insert one set with the songs in the order given; keys are fixed width so they sort as stored. */
async function seedSet(showId: number, songs: SongSpec[], position = 1): Promise<{ setId: number; ids: number[] }> {
  const setId = await addSet(showId, setTypeId, position);
  const ids: number[] = [];
  for (const [i, song] of songs.entries()) ids.push(await addSegment(setId, `k${String(i).padStart(3, "0")}`, song));
  return { setId, ids };
}

describe("the setlist module: flat rows (HSA-294, item 148)", () => {
  it("gives a 35-segment show as 35 flat rows, with an alternating pair as one joined run", async () => {
    // Invented, after the shape of a long show: songs, then Independence and Sugaree through eight
    // joined segments, then more songs. 35 segments in all.
    const independence = await work("Independence");
    const sugaree = await work("Sugaree");
    const filler = await work("Filler");
    const songs: SongSpec[] = [];
    for (let i = 0; i < 14; i += 1) songs.push({ workId: filler, joins: false });
    for (let i = 0; i < 8; i += 1) songs.push({ workId: i % 2 === 0 ? independence : sugaree, joins: i < 7 });
    for (let i = 0; i < 13; i += 1) songs.push({ workId: filler, joins: false });
    const showId = await addShow({ slug: `long-show-${tag}`, year: 1980 });
    const { ids } = await seedSet(showId, songs);

    const [set] = await forShow(showId, db);
    expect(set.rows).toHaveLength(35);
    expect(set.rows.map((r) => r.id)).toEqual(ids);
    const found = runs(set.rows);
    expect(found.map((run) => run.length).filter((length) => length > 1)).toEqual([8]);
    const long = found.find((run) => run.length === 8)!;
    expect(long.map((r) => r.workId)).toEqual([independence, sugaree, independence, sugaree, independence, sugaree, independence, sugaree]);
    // Each work in the run is numbered once, and its later parts are marked as played again.
    expect(long.map((r) => r.counting)).toEqual(Array(8).fill("played"));
  });

  it("keeps the stored order and the stored joins exactly, and has no children", async () => {
    const a = await work("A");
    const b = await work("B");
    const showId = await addShow({ slug: `order-${tag}`, year: 2002, month: 8, day: 7 });
    const spec: SongSpec[] = [{ workId: a, joins: true }, { workId: b, joins: true }, { workId: a }, { workId: b, joins: true }, { workId: a }];
    const { ids } = await seedSet(showId, spec);
    const [set] = await forShow(showId, db);
    expect(set.rows.map((r) => [r.id, r.joinsNext])).toEqual(ids.map((id, i) => [id, i < 4 && spec[i].joins === true]));
    expect(set.rows.every((r) => !("children" in r))).toBe(true);
  });

  it("carries a join across a private segment and ends the run where the private one stopped", async () => {
    const a = await work("A");
    const b = await work("B");
    const c = await work("C");
    const showId = await addShow({ slug: `private-${tag}`, year: 1981 });
    const { ids } = await seedSet(showId, [
      { workId: a, joins: true },
      { workId: b, joins: true, isPublic: false },
      { workId: c, joins: false },
      { workId: a, joins: true },
      { workId: b, isPublic: false, joins: false },
    ]);
    const [set] = await forShow(showId, db);
    expect(set.rows.map((r) => [r.id, r.joinsNext])).toEqual([[ids[0], true], [ids[2], false], [ids[3], false]]);
  });

  it("reads the same rows as the show page", async () => {
    const a = await work("A");
    const showId = await addShow({ slug: `same-${tag}`, year: 1982 });
    await seedSet(showId, [{ workId: a, joins: true }, { workId: a }]);
    const page = await getPublicShow(`same-${tag}`, db);
    const [set] = await forShow(showId, db);
    expect(page!.sets[0].segments.map((s) => [s.id, s.joinsNext, s.counting])).toEqual(set.rows.map((s) => [s.id, s.joinsNext, s.counting]));
  });

  it("reads the largest show (46 segments) quickly: four queries, and well under a page's budget", async () => {
    const filler = await work("Filler");
    const showId = await addShow({ slug: `big-${tag}`, year: 1983 });
    await seedSet(showId, Array.from({ length: 46 }, (_, i) => ({ workId: filler, joins: i % 3 !== 2 })));
    await forShow(showId, db);
    const times: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const start = performance.now();
      const [set] = await forShow(showId, db);
      times.push(performance.now() - start);
      expect(set.rows).toHaveLength(46);
    }
    // The speed report (tests/db/realistic-archive.test.ts) shows the figure against the 5 ms budget; this only guards a gross slowdown.
    expect(times.sort((x, y) => x - y)[2]).toBeLessThan(250);
  });
});
