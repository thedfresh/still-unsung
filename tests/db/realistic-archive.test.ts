// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServerAlone } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { pagesWithContent } from "@/lib/data/menu";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { getPublicShow, publicShowExists } from "@/lib/data/public/show";
import { getPublicWorkPage, publicWorkExists } from "@/lib/data/public/work";
import { getPrisma } from "@/lib/db";
import { FLAG_GATED_FIELDS, PRIVATE_FIELDS } from "@/lib/visibility/private-fields";
import { GUIDE_SLUG, ITEM_MARKS, LEAK_MARK, privateIndexes, type PrivateItem } from "../support/archive-plan";
import { largestRecords, pageLoads } from "../support/page-loads";
import { seedRealisticArchive, type RealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { createTimingClient, ENFORCE_SPEED_BUDGETS, measurePage, publishReport, speedReport, type PageResult } from "../support/speed-check";

// The realistic archive, the leak test and the speed check (HSA-289).
// One generated archive is seeded once for the file. The leak test searches every public page
// data load, and every page the plain public server draws, for a private record or a private
// field: once for each of the seven kinds the curator keeps private, and once for the generic rule
// (HSA-319). The speed check times the same loads against the design's budgets, and only reports
// until `ENFORCE_SPEED_BUDGETS` is set; a page over its own `limit` fails.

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

/**
 * The IDs of the private records the plan holds, by kind. A private set or segment, and everything
 * under a private set, show or segment, carries no marker, so the test looks for its ID. Entity
 * IDs are unique across kinds.
 */
function privateIds(): { shows: Set<number>; places: Set<number>; other: Set<number> } {
  const { plan, ids } = archive;
  const hidden = privateIndexes(plan);
  const of = <T extends { isPublic: boolean }>(list: T[], written: number[]) => written.filter((_, i) => !list[i].isPublic);
  return {
    shows: new Set(of(plan.shows, ids.shows)),
    places: new Set(of(plan.places, ids.places)),
    other: new Set([
      ...hidden.sets.map((i) => ids.sets[i]),
      ...hidden.segments.map((i) => ids.segments[i]),
      ...of(plan.works, ids.works),
      ...of(plan.people, ids.people),
      ...of(plan.bands, ids.bands),
    ]),
  };
}

/** One public output: a page's data load, or a page of the plain server as HTML. */
interface Output {
  name: string;
  /** The output as lower-case text. */
  text: string;
  /** The `id` values of a data load; none for HTML. */
  ids: Set<number>;
}

/** The one page load that only a signed-in admin gets. */
const ADMIN_VIEW = "Show page, Sources view";

let outputs: Output[] | null = null;
const logLines: string[] = [];

/**
 * The public addresses the plain server draws on the archive: the home page, every list, a page of
 * each kind, search, the text pages and the guide page. With its menu, page metadata and JSON-LD,
 * and the stored show list. Each must answer 200.
 */
function plainAddresses(): string[] {
  const { plan } = archive;
  const { show, work } = largestRecords(archive);
  const year = plan.shows.find((s) => s.slug === show)!.year;
  const venue = plan.places.find((p) => p.isPublic && p.kind === "hall")!;
  const band = plan.bands.find((b) => b.isPublic)!;
  const person = plan.people.find((p, i) => p.isPublic && plan.members.some((m) => m.person === i))!;
  return [
    "/", "/shows", `/shows/${year}`, `/shows/${show}`, `/shows/${show}?view=verbose`, "/songs", `/songs/${work}`,
    "/places", `/places/${venue.slug}`, `/places/${plan.places[0].slug}`, "/bands", `/bands/${band.slug}`, `/people/${person.slug}`,
    // The results page repeats the text typed, so it searches for the word every private name holds, not the mark.
    "/search?q=Private", "/search?q=Private+Venue", `/guides/${GUIDE_SLUG}`, "/about", "/credits", "/contact",
    "/shows-that-werent", "/tapes", "/tapes?view=setlist", "/tapes?view=none", "/updates?days=90", "/explore",
    // The markdown copies of the largest show and song, and the index that names them.
    `/shows/${show}.md`, `/songs/${work}.md`, "/llms.txt",
  ];
}

/** Every public output, read once for the file: the data loads, then the plain server's pages. */
async function everyOutput(): Promise<Output[]> {
  if (outputs) return outputs;
  const found: Output[] = [];
  for (const page of pageLoads(timing.db, archive)) {
    const result = await page.load();
    const text = textOf(result).toLowerCase();
    // The Sources view is for a signed-in admin: its data holds a citation's note, and never its excerpt.
    const shown = page.name === ADMIN_VIEW ? text.replaceAll(ITEM_MARKS["citation notes"][0], "") : text;
    found.push({ name: page.name, text: shown, ids: idsOf(result) });
  }
  const server = await startPlainServerAlone((line, error) => logLines.push(`${line} ${String(error ?? "")}`));
  try {
    for (const path of plainAddresses()) {
      const response = await fetch(`${server.origin}${path}`, { redirect: "manual" });
      expect(response.status, `the plain server draws ${path}`).toBe(200);
      found.push({ name: `plain ${path}`, text: (await response.text()).toLowerCase(), ids: new Set() });
    }
  } finally {
    await server.stop();
  }
  outputs = found;
  return found;
}

/** Each output that holds one of the marks or one of the IDs, with what it holds. */
function leaksOf(found: Output[], marks: readonly string[], ids: Set<number> = new Set()): string[] {
  return found.flatMap((output) => [
    ...marks.filter((mark) => output.text.includes(mark)).map((mark) => `${output.name}: "${mark}"`),
    ...[...output.ids].filter((id) => ids.has(id)).map((id) => `${output.name}: the ID ${id}`),
  ]);
}

/**
 * Above zero when the archive holds every form of a kind (a product of counts): a check of a kind
 * with none proves nothing.
 */
const SEEDED: Record<PrivateItem, () => Promise<number>> = {
  "private notes": () => db.note.count({ where: { isPublic: false, body: { contains: ITEM_MARKS["private notes"][0] } } }),
  "whole shows": () => db.show.count({ where: { entity: { isPublic: false } } }),
  "a private venue": () => db.place.count({ where: { entity: { isPublic: false }, slug: { startsWith: `${LEAK_MARK}-venue-` } } }),
  "private sources": async () =>
    (await db.citation.count({ where: { source: { entity: { isPublic: false } } } })) * (await db.source.count({ where: { extractedText: { not: null } } })),
  "guide pages": () => db.guidePage.count({ where: { entity: { isPublic: false } } }),
  "rights-limited lyrics": async () =>
    (await db.segment.count({ where: { wordsPublic: false, wordsAsHeard: `${LEAK_MARK} words sung` } })) *
    (await db.segment.count({ where: { wordsPublic: false, wordsAsHeard: `${LEAK_MARK} words spoken`, onShowPage: true } })) *
    (await db.versionPassage.count({ where: { version: { wordingPublic: false }, wording: { not: null } } })),
  "citation notes": () => db.citation.count({ where: { note: { not: null }, excerpt: { not: null }, source: { entity: { isPublic: true } } } }),
};

describe("the leak test", () => {
  // HSA-319: the seven kinds the curator keeps private, each on its own (docs/CONVENTIONS.md, section 13).
  it.each(Object.keys(ITEM_MARKS) as PrivateItem[])("never shows %s on a public page or in its data", async (item) => {
    expect(await SEEDED[item](), `the archive holds ${item}`).toBeGreaterThan(0);
    const hidden = privateIds();
    const ids = item === "whole shows" ? hidden.shows : item === "a private venue" ? hidden.places : new Set<number>();
    expect(leaksOf(await everyOutput(), ITEM_MARKS[item], ids)).toEqual([]);
  }, 300_000);

  it("draws a public text's link to a private record as the author's words, with no link", async () => {
    const guide = (await everyOutput()).find((output) => output.name === `plain /guides/${GUIDE_SLUG}`)!;
    for (const words of ["house concert", "lost song", "notebook", "a draft"]) expect(guide.text).toContain(words);
    expect(guide.text).not.toMatch(/href="\/(?:places|songs|guides)\/zzleak/);
  }, 300_000);

  // The generic rule: any other private record is hidden wherever it would appear, and no page selects a private field.
  it("shows no private record and no private field on any page", async () => {
    const hidden = privateIds();
    expect(leaksOf(await everyOutput(), [LEAK_MARK], new Set([...hidden.shows, ...hidden.places, ...hidden.other]))).toEqual([]);
    for (const page of pageLoads(timing.db, archive)) {
      const keys = keysOf(await page.load());
      for (const field of NEVER_SELECTED) expect(keys.has(field), `${page.name}: the private field ${field} is in the result`).toBe(false);
    }
    expect(logLines.filter((line) => line.toLowerCase().includes(LEAK_MARK)), "the plain server's log").toEqual([]);
  }, 300_000);

  it("answers a private record as missing, and the plain server draws no private address", async () => {
    const { plan } = archive;
    for (const show of plan.shows.filter((s) => !s.isPublic).slice(0, 20)) {
      expect(await getPublicShow(show.slug, timing.db), show.slug).toBeNull();
      expect(await publicShowExists(show.slug, timing.db), show.slug).toBe(false);
    }
    for (const work of plan.works.filter((w) => !w.isPublic).slice(0, 10)) {
      expect(await getPublicWorkPage(work.slug, timing.db), work.slug).toBeNull();
      expect(await publicWorkExists(work.slug, timing.db), work.slug).toBe(false);
    }
    for (const place of plan.places.filter((p) => !p.isPublic)) expect(await getPublicPlacePage(place.slug, timing.db), place.slug).toBeNull();
    for (const band of plan.bands.filter((b) => !b.isPublic)) expect(await getPublicBandPage(band.slug, timing.db), band.slug).toBeNull();
    for (const person of plan.people.filter((p) => !p.isPublic).slice(0, 10)) expect(await getPublicPersonPage(person.slug, timing.db), person.slug).toBeNull();
    const draft = `${LEAK_MARK}-guide-draft`;
    expect(await getPublicGuidePage(draft)).toBeNull();
    // The menu and the sitemap list a guide page from this check.
    expect([...(await pagesWithContent()).paths].filter((path) => path.includes(LEAK_MARK))).toEqual([]);

    // The plain server passes each private address on to Next.js (the stand-in's 299), which answers 404.
    const privateAddresses = [
      `/shows/${plan.shows.find((s) => !s.isPublic)!.slug}`,
      `/places/${plan.places.find((p) => !p.isPublic && p.kind === "hall")!.slug}`,
      `/songs/${plan.works.find((w) => !w.isPublic)!.slug}`,
      `/bands/${plan.bands.find((b) => !b.isPublic)!.slug}`,
      `/people/${plan.people.find((p) => !p.isPublic)!.slug}`,
      `/guides/${draft}`,
    ];
    const server = await startPlainServerAlone(() => {});
    try {
      for (const path of privateAddresses) expect((await fetch(`${server.origin}${path}`, { redirect: "manual" })).status, path).toBe(299);
    } finally {
      await server.stop();
    }
  }, 180_000);
});

describe("the speed check", () => {
  it("times every public page data load against the design's budgets", async () => {
    const results: PageResult[] = [];
    for (const page of pageLoads(timing.db, archive)) results.push(await measurePage(timing, page.name, page.kind, page.load, page.limit));
    publishReport(speedReport(results));
    expect(results.filter((r) => r.broken.length > 0).map((r) => `${r.name}: ${r.broken.join(", ")}`), "a page reads more than its limit (tests/support/page-loads.ts)").toEqual([]);
    if (ENFORCE_SPEED_BUDGETS) expect(results.filter((r) => r.over.length > 0).map((r) => `${r.name}: ${r.over.join(", ")}`)).toEqual([]);
  }, 300_000);
});
