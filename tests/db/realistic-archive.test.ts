import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { getAdjacentPublicShows, getPublicShow, publicShowExists } from "@/lib/data/public/show";
import { getPublicSegmentDetails } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { getPublicWorkPage, publicWorkExists } from "@/lib/data/public/work";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { FLAG_GATED_FIELDS, PRIVATE_FIELDS } from "@/lib/visibility/private-fields";
import { LEAK_MARK } from "../support/archive-plan";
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

/** Every key name in a result, to check no private field is selected. */
function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, into));
  else if (value instanceof Map) [...value.values()].forEach((item) => keysOf(item, into));
  else if (value && typeof value === "object" && !(value instanceof Date)) {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      keysOf(item, into);
    }
  }
  return into;
}

/** The private fields no page may select, not even a null. The gated ones are checked by value. */
const NEVER_SELECTED = Object.values(PRIVATE_FIELDS)
  .flat()
  .filter((field) => !Object.keys(FLAG_GATED_FIELDS).some((gated) => gated.endsWith(`.${field}`)));

function expectNoLeak(name: string, result: unknown) {
  const text = JSON.stringify(result, (_key, value) => (value instanceof Map ? [...value.entries()] : value)) ?? "";
  expect(text.toLowerCase().includes(LEAK_MARK), `${name}: a private record or value is in the result`).toBe(false);
  const keys = keysOf(result);
  for (const field of NEVER_SELECTED) expect(keys.has(field), `${name}: the private field ${field} is in the result`).toBe(false);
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

describe("the speed check", () => {
  it("times every public page data load against the design's budgets", async () => {
    const results: PageResult[] = [];
    for (const page of pageLoads(timing.db, archive)) results.push(await measurePage(timing, page.name, page.kind, page.load));
    publishReport(speedReport(results));
    if (ENFORCE_SPEED_BUDGETS) expect(results.filter((r) => r.over.length > 0).map((r) => `${r.name}: ${r.over.join(", ")}`)).toEqual([]);
  }, 300_000);
});
