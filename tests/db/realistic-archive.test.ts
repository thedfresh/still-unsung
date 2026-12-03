import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { getAdjacentPublicShows, getPublicShow, publicShowExists } from "@/lib/data/public/show";
import { getPublicSegmentDetails } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { getPublicWorkPage, publicWorkExists } from "@/lib/data/public/work";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { countedIn, countedPlayWhere, HEARD_SELECT, heardWhere, heardWord } from "@/lib/data/counting";
import { forShow, numberSongs } from "@/lib/data/setlist";
import { getPrisma } from "@/lib/db";
import { FLAG_GATED_FIELDS, PRIVATE_FIELDS } from "@/lib/visibility/private-fields";
import { countedPlays, LEAK_MARK, privateIndexes, workWithPrivateSegments } from "../support/archive-plan";
import { pageLoads } from "../support/page-loads";
import { seedRealisticArchive, type RealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { createTimingClient, ENFORCE_SPEED_BUDGETS, measurePage, publishReport, speedReport, type PageResult } from "../support/speed-check";

// The realistic archive, the leak test and the speed check (HSA-289; docs/architecture.md, section
// 6). One generated archive is seeded once for the file. The leak test searches every public page
// data load for a private record or a private field. The speed check times the same loads against
// the design's budgets, and only reports until `ENFORCE_SPEED_BUDGETS` is set.

const db = getPrisma();
const timing = createTimingClient(process.env.DATABASE_URL!);
let archive: RealisticArchive;

beforeAll(async () => {
  await resetDatabase(db);
  archive = await seedRealisticArchive();
}, 180_000);

afterAll(async () => {
  await timing.db.$disconnect();
});

describe("the generated archive", () => {
  it("has the size of the real archive", async () => {
    const [shows, segments, works, people] = await Promise.all([db.show.count(), db.segment.count(), db.work.count(), db.person.count()]);
    expect(shows).toBeGreaterThanOrEqual(800);
    expect(segments).toBeGreaterThanOrEqual(8000);
    expect(works).toBeGreaterThanOrEqual(450);
    expect(people).toBeGreaterThanOrEqual(250);
  });

  it("has private records at every level, and the hard cases", async () => {
    const privateOf = (kind: string) => db.entity.count({ where: { kind: kind as never, isPublic: false } });
    for (const kind of ["SHOW", "SET", "SEGMENT", "WORK", "PERSON", "BAND", "PLACE"]) expect(await privateOf(kind), kind).toBeGreaterThan(0);
    expect(await db.segment.count({ where: { extent: "FRAGMENT" } })).toBeGreaterThan(0);
    expect(await db.segment.count({ where: { extent: "ABORTED" } })).toBeGreaterThan(0);
    expect(await db.segment.count({ where: { joinsNext: "RUNS_INTO" } })).toBeGreaterThan(0);
    expect(await db.set.count({ where: { setType: { name: "soundcheck" } } })).toBeGreaterThan(0);
    expect(await db.show.count({ where: { status: { in: ["CANCELED", "SPURIOUS", "UNKNOWN"] } } })).toBeGreaterThan(0);
  });
});

/** Visit every key and value of a result, to any depth, through arrays, Sets and Maps. */
function walk(value: unknown, visit: (key: string, item: unknown) => void): void {
  if (Array.isArray(value) || value instanceof Set) [...value].forEach((item) => walk(item, visit));
  else if (value instanceof Map) {
    for (const [key, item] of value) {
      if (typeof key === "string") visit(key, item);
      walk(item, visit);
    }
  } else if (value && typeof value === "object" && !(value instanceof Date)) {
    for (const [key, item] of Object.entries(value)) {
      visit(key, item);
      walk(item, visit);
    }
  }
}

/** Every key name in a result, to check no private field is selected. */
function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  walk(value, (key) => into.add(key));
  return into;
}

/** Every value of an `id` key in a result. */
function idsOf(value: unknown): Set<number> {
  const ids = new Set<number>();
  walk(value, (key, item) => {
    if (key === "id" && typeof item === "number") ids.add(item);
  });
  return ids;
}

/** The text of a result, with a Map as its entries and a Set as its values. */
const textOf = (result: unknown) =>
  JSON.stringify(result, (_key, value) => (value instanceof Map ? [...value.entries()] : value instanceof Set ? [...value] : value)) ?? "";

/** The private fields no page may select, not even a null. The gated ones are checked by value. */
const NEVER_SELECTED = Object.values(PRIVATE_FIELDS)
  .flat()
  .filter((field) => !Object.keys(FLAG_GATED_FIELDS).some((gated) => gated.endsWith(`.${field}`)));

/** The IDs of every private set and segment (and everything under a private set, show or segment). They carry no marker. */
function hiddenIds(): Set<number> {
  const hidden = privateIndexes(archive.plan);
  return new Set([...hidden.sets.map((i) => archive.ids.sets[i]), ...hidden.segments.map((i) => archive.ids.segments[i])]);
}

function expectNoLeak(name: string, result: unknown) {
  expect(textOf(result).toLowerCase().includes(LEAK_MARK), `${name}: a private record or value is in the result`).toBe(false);
  const keys = keysOf(result);
  for (const field of NEVER_SELECTED) expect(keys.has(field), `${name}: the private field ${field} is in the result`).toBe(false);
  const hidden = hiddenIds();
  const leaked = [...idsOf(result)].filter((id) => hidden.has(id));
  expect(leaked, `${name}: the ID of a private set or segment is in the result`).toEqual([]);
}

describe("the leak test", () => {
  it("shows no private record and no private field on any page", async () => {
    for (const page of pageLoads(timing.db, archive)) expectNoLeak(page.name, await page.load());
  }, 180_000);

  it("shows none on a spread of shows, in every view", async () => {
    const { plan } = archive;
    const slugs = plan.shows.filter((s, i) => s.isPublic && i % 12 === 0).map((s) => s.slug);
    for (const slug of slugs) {
      const show = await getPublicShow(slug, timing.db);
      expect(show, slug).not.toBeNull();
      expectNoLeak(slug, [show, await getAdjacentPublicShows(show!.id, timing.db), await getPublicSegmentDetails(show!.sets, timing.db), await getPublicShowSources(show!, timing.db)]);
    }
  }, 180_000);

  it("shows none on a spread of songs, bands, people and places", async () => {
    const { plan, ids } = archive;
    const every = <T extends { isPublic: boolean }>(rows: T[], step: number) => rows.flatMap((row, i) => (row.isPublic && i % step === 0 ? [i] : []));
    for (const i of every(plan.works, 9)) {
      const work = await getPublicWorkPage(plan.works[i].slug, timing.db);
      expect(work, plan.works[i].slug).not.toBeNull();
      expectNoLeak(plan.works[i].slug, [work, await getPublicWorkPerformances(ids.works[i], 1, timing.db)]);
    }
    for (const i of every(plan.bands, 1)) expectNoLeak(plan.bands[i].slug, await getPublicBandPage(plan.bands[i].slug, 1, timing.db));
    for (const i of every(plan.people, 7)) expectNoLeak(plan.people[i].slug, await getPublicPersonPage(plan.people[i].slug, 1, timing.db));
    for (const i of every(plan.places, 6)) expectNoLeak(plan.places[i].slug, await getPublicPlacePage(plan.places[i].slug, 1, timing.db));
  }, 180_000);

  it("counts only the public segments of a work on its song page", async () => {
    const { plan, ids } = archive;
    const index = workWithPrivateSegments(plan);
    const expected = countedPlays(plan, index, true);
    expect(expected).toBeLessThan(countedPlays(plan, index, false));
    const page = await getPublicWorkPerformances(ids.works[index], 1, timing.db);
    expect(page.total).toBe(expected);
  });

  it("answers a private record as missing", async () => {
    const { plan } = archive;
    for (const show of plan.shows.filter((s) => !s.isPublic).slice(0, 20)) {
      expect(await getPublicShow(show.slug, timing.db), show.slug).toBeNull();
      expect(await publicShowExists(show.slug, timing.db), show.slug).toBe(false);
    }
    for (const work of plan.works.filter((w) => !w.isPublic).slice(0, 10)) {
      expect(await getPublicWorkPage(work.slug, timing.db), work.slug).toBeNull();
      expect(await publicWorkExists(work.slug, timing.db), work.slug).toBe(false);
    }
    for (const place of plan.places.filter((p) => !p.isPublic)) expect(await getPublicPlacePage(place.slug, 1, timing.db), place.slug).toBeNull();
    for (const band of plan.bands.filter((b) => !b.isPublic)) expect(await getPublicBandPage(band.slug, 1, timing.db), band.slug).toBeNull();
    for (const person of plan.people.filter((p) => !p.isPublic).slice(0, 10)) expect(await getPublicPersonPage(person.slug, 1, timing.db), person.slug).toBeNull();
  }, 180_000);
});

describe("the song numbers", () => {
  it("number exactly the counted plays of countedIn, on every show", async () => {
    const showIds = (await db.show.findMany({ select: { id: true } })).map((show) => show.id);
    const marks = await countedIn(db, showIds);
    const numbered: number[] = [];
    const fragments: number[] = [];
    for (const showId of showIds) {
      const numbers = numberSongs((await forShow(showId, db)).map((set) => ({ segments: set.rows })));
      for (const [id, number] of numbers) {
        if (number.number !== null) numbered.push(id);
        if (number.fragment) fragments.push(id);
      }
    }
    const marked = (want: (mark: string) => boolean) => [...marks].flatMap(([id, mark]) => (want(mark) ? [id] : []));
    const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);
    expect(numbered.length).toBeGreaterThan(1000);
    expect(sorted(numbered)).toEqual(sorted(marked((mark) => mark === "played")));
    expect(sorted(fragments)).toEqual(sorted(marked((mark) => mark === "fragment" || mark === "aborted")));
  }, 180_000);
});

describe("the counting marks", () => {
  it("countedIn gives the same played and heard marks as reading the two rules apart", async () => {
    const showIds = (await db.show.findMany({ select: { id: true } })).map((show) => show.id);
    const together = await countedIn(db, showIds);
    const separate = new Map<number, string>();
    const played = await db.segment.findMany({ where: { AND: [countedPlayWhere(), { set: { showId: { in: showIds } } }] }, select: { id: true } });
    for (const { id } of played) separate.set(id, "played");
    const heard = await db.segment.findMany({ where: { AND: [heardWhere(), { set: { showId: { in: showIds } } }] }, select: HEARD_SELECT });
    for (const row of heard) {
      expect(separate.has(row.id), `segment ${row.id} is both played and heard`).toBe(false);
      separate.set(row.id, heardWord(row));
    }
    expect(together.size).toBeGreaterThan(1000);
    expect(new Map([...together].sort((a, b) => a[0] - b[0]))).toEqual(new Map([...separate].sort((a, b) => a[0] - b[0])));
  }, 180_000);
});

describe("the speed check", () => {
  it("times every public page data load against the design's budgets", async () => {
    const results: PageResult[] = [];
    for (const page of pageLoads(timing.db, archive)) results.push(await measurePage(timing, page.name, page.kind, page.load));
    publishReport(speedReport(results));
    if (ENFORCE_SPEED_BUDGETS) expect(results.filter((r) => r.over.length > 0).map((r) => `${r.name}: ${r.over.join(", ")}`)).toEqual([]);
  }, 300_000);
});
