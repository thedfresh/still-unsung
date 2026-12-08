import { randomBytes, randomInt } from "node:crypto";
import { query } from "./auth-fixtures";
import { addNote, addSetlist, addShow, entity, listValue, row } from "./show-builder";

/**
 * Invented shows for the show list tests (HSA-251), written with plain SQL so the database tests
 * and the browser tests share it. Names carry a random suffix and the shows sit in a random year,
 * so parallel tests never collide. Synthetic data only.
 *
 * Every show is in the year `year`. In date order:
 * 1. year only, band B, no place, no setlist (counted);
 * 2. month 3 day 1, band A at the Hall: Alpha › Beta, a fragment of Gamma, a private segment, a
 *    song whose work is private (counted);
 * 3. month 5 day `onDay`, band B at the Club: Beta (counted);
 * 4. month 5 day 20, band C (sat in with) at the Hall, Gus a guest: Alpha partial (counted);
 * 5. month 7, band A at the Hall: a fragment of Alpha only (counted; not a play of Alpha);
 * 6. month 8 day 1, band A at the Hall, canceled (listed only with `all`);
 * 7. month 9 day 1, band A, private (never listed).
 * The Hall is in Testville; the Club is in Othertown. Jane is a member of band A with no dates.
 */
export interface ShowListFixture {
  tag: string;
  year: number;
  /** The month and day of show 3, "05-13" unless given. */
  on: string;
  names: { bandA: string; bandB: string; bandC: string; jane: string; gus: string; alpha: string; otherAlpha: string; beta: string; gamma: string; hall: string; testville: string };
  slugs: { bandA: string; bandB: string; bandC: string; alpha: string; hall: string };
  /** The show slugs, by the numbers above. */
  shows: Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string>;
  /** A private spelling of Alpha: the public filter never matches it (item 142, HSA-269). */
  matchSpelling: string;
  /** An other name of Alpha that is not shown: the public filter never matches it either. */
  hiddenName: string;
  /** Text that must never appear on a page. */
  secret: string[];
}

async function band(name: string, slug: string, isHunterBand: boolean, isPublic = true): Promise<number> {
  const id = await entity("BAND", isPublic);
  await row("bands", ["id", "name", "slug", "isHunterBand"], [id, name, slug, isHunterBand]);
  return id;
}

async function place(name: string, slug: string, parentId: number | null): Promise<number> {
  const id = await entity("PLACE");
  await row("places", ["id", "parentId", "slug"], [id, parentId, slug]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, name, 1]);
  return id;
}

async function person(name: string, slug: string): Promise<number> {
  const id = await entity("PERSON");
  await row("people", ["id", "name", "key", "slug", "email"], [id, name, `key-${id}`, slug, `${slug}@example.test`]);
  return id;
}

async function work(
  title: string,
  slug: string | null,
  workKindId: number,
  over: { isPublic?: boolean; other?: string[]; shown?: string[]; match?: string[] } = {},
): Promise<number> {
  const id = await entity("WORK", over.isPublic ?? true);
  await row(
    "works",
    ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"],
    [id, title, slug, workKindId, over.other ?? [], over.shown ?? [], over.match ?? []],
  );
  return id;
}

/**
 * A year with no show in it. The tests count the shows of their year, and other tests seed shows
 * in 1900-1969 (`freeDate`), at fixed dates in the 1970s and 1980s, and in 3000 and later. So the
 * year is drawn from 1100-1899 and checked against the database.
 */
async function emptyYear(): Promise<number> {
  for (;;) {
    const year = randomInt(1100, 1900);
    const taken = await query(`SELECT 1 FROM shows WHERE "dateYear" = $1 LIMIT 1`, [year]);
    if (taken.length === 0) return year;
  }
}

export async function seedShowList(options: { year?: number; on?: { month: number; day: number } } = {}): Promise<ShowListFixture> {
  const tag = randomBytes(4).toString("hex");
  const year = options.year ?? (await emptyYear());
  const on = options.on ?? { month: 5, day: 13 };
  const names = {
    bandA: `Test Homeband ${tag}`,
    bandB: `Test Otherband ${tag}`,
    bandC: `Test Hostband ${tag}`,
    jane: `Jane Member ${tag}`,
    gus: `Gus Visitor ${tag}`,
    alpha: `Alpha Song ${tag}`,
    otherAlpha: `Other Alpha ${tag}`,
    beta: `Beta Song ${tag}`,
    gamma: `Gamma Song ${tag}`,
    hall: `Test Hall ${tag}`,
    testville: `Testville ${tag}`,
  };
  const slugs = { bandA: `test-homeband-${tag}`, bandB: `test-otherband-${tag}`, bandC: `test-hostband-${tag}`, alpha: `alpha-song-${tag}`, hall: `test-hall-${tag}` };
  const secret = { band: `PRIVATE-BAND-${tag}`, work: `PRIVATE-WORK-${tag}`, segment: `PRIVATE-SEGMENT-WORK-${tag}`, legacy: `LEGACY-DATA-${tag}`, match: `ALFAMATCH${tag}`, hiddenName: `ALFAHIDDEN${tag}` };

  const workKindId = await row("work_kinds", ["name", "tickedByDefault"], [`song ${tag}`, true], false);
  const setTypeId = await row("set_types", ["name", "displayName"], [`set ${tag}`, ""], false);
  const bandA = await band(names.bandA, slugs.bandA, true);
  const bandB = await band(names.bandB, slugs.bandB, true);
  const bandC = await band(names.bandC, slugs.bandC, false);
  await band(secret.band, `private-band-${tag}`, true, false);

  const testville = await place(names.testville, `testville-${tag}`, null);
  const hall = await place(names.hall, slugs.hall, testville);
  const othertown = await place(`Othertown ${tag}`, `othertown-${tag}`, null);
  const club = await place(`Test Club ${tag}`, `test-club-${tag}`, othertown);

  const alpha = await work(names.alpha, slugs.alpha, workKindId, {
    other: [names.otherAlpha, secret.hiddenName],
    shown: [names.otherAlpha],
    match: [secret.match],
  });
  const beta = await work(names.beta, `beta-song-${tag}`, workKindId);
  const gamma = await work(names.gamma, null, workKindId);
  const hidden = await work(secret.work, `private-work-${tag}`, workKindId, { isPublic: false });
  const hiddenSegmentWork = await work(secret.segment, null, workKindId);

  const shows = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, `${year}-list-test-${n}-${tag}`])) as ShowListFixture["shows"];
  const ids: Record<number, number> = {};
  ids[1] = await addShow({ slug: shows[1], year, month: null, day: null, bandId: bandB });
  ids[2] = await addShow({ slug: shows[2], year, month: 3, day: 1, bandId: bandA, placeId: hall, legacy: secret.legacy });
  ids[3] = await addShow({ slug: shows[3], year, month: on.month, day: on.day, bandId: bandB, placeId: club });
  ids[4] = await addShow({ slug: shows[4], year, month: 5, day: 20, bandId: bandC, placeId: hall });
  ids[5] = await addShow({ slug: shows[5], year, month: 7, day: null, bandId: bandA, placeId: hall });
  ids[6] = await addShow({ slug: shows[6], year, month: 8, day: 1, bandId: bandA, placeId: hall, status: "CANCELED" });
  ids[7] = await addShow({ slug: shows[7], year, month: 9, day: 1, bandId: bandA, isPublic: false });

  await addSetlist(ids[2], setTypeId, [
    { workId: alpha, joins: true },
    { workId: beta },
    { workId: gamma, extent: "FRAGMENT" },
    { workId: hiddenSegmentWork, isPublic: false },
    { workId: hidden },
  ]);
  await addSetlist(ids[3], setTypeId, [{ workId: beta }]);
  await addSetlist(ids[4], setTypeId, [{ workId: alpha, extent: "PARTIAL" }]);
  await addSetlist(ids[5], setTypeId, [{ workId: alpha, extent: "FRAGMENT" }]);
  await addSetlist(ids[6], setTypeId, [{ workId: alpha }]);
  await addSetlist(ids[7], setTypeId, [{ workId: alpha }]);

  const jane = await person(names.jane, `jane-member-${tag}`);
  await row("lineup_entries", ["id", "personId", "bandId"], [await entity("LINEUP_ENTRY"), jane, bandA]);
  const gus = await person(names.gus, `gus-visitor-${tag}`);
  await row("lineup_entries", ["id", "personId", "showId"], [await entity("LINEUP_ENTRY"), gus, ids[4]]);

  return { tag, year, on: `${String(on.month).padStart(2, "0")}-${String(on.day).padStart(2, "0")}`, names, slugs, shows, matchSpelling: secret.match, hiddenName: secret.hiddenName, secret: Object.values(secret) };
}

/** The names `addTimelineFacts` writes. The two secrets must never appear on a page. */
export interface TimelineFacts {
  headliner: string;
  partner: string;
  reason: string;
  secretAct: string;
  secretNote: string;
}

async function showIdOf(slug: string): Promise<number> {
  return (await query<{ id: number }>(`SELECT id FROM shows WHERE slug = $1`, [slug]))[0].id;
}

async function billEntry(showId: number, actBandId: number, role: string, position: number): Promise<void> {
  await row("bill_entries", ["id", "showId", "actBandId", "role", "position"], [await entity("BILL_ENTRY"), showId, actBandId, role, position]);
}

/**
 * The year list's facts (HSA-385) on top of `seedShowList`. Show 3: Hunter's band opened for a
 * headliner, with a partner and a private act on the bill. Show 2: an incomplete set, a long
 * public note and a private note.
 */
export async function addTimelineFacts(fixture: ShowListFixture): Promise<TimelineFacts> {
  const tag = fixture.tag;
  const facts = {
    headliner: `Test Headliner ${tag}`,
    partner: `Test Partner ${tag}`,
    reason: `Inferred from the tape ${tag}`,
    secretAct: `PRIVATE-ACT-${tag}`,
    secretNote: `PRIVATE-NOTE-${tag}`,
  };
  const three = await showIdOf(fixture.shows[3]);
  const [own] = await query<{ id: number }>(`SELECT "bandId" AS id FROM shows WHERE id = $1`, [three]);
  await billEntry(three, own.id, "OPENER", 1);
  await billEntry(three, await band(facts.headliner, `test-headliner-${tag}`, false), "HEADLINER", 2);
  await billEntry(three, await band(facts.partner, `test-partner-${tag}`, false), "CO_BILL", 3);
  await billEntry(three, await band(facts.secretAct, `private-act-${tag}`, false, false), "CO_BILL", 4);

  const two = await showIdOf(fixture.shows[2]);
  const reason = await row("incomplete_reasons", ["name"], [facts.reason], false);
  await query(`UPDATE sets SET "incompleteReasonId" = $1 WHERE "showId" = $2`, [reason, two]);
  await addNote(`${facts.secretNote} is private.`, false, two);
  const long = `First line of the **show note** with [[song:${fixture.slugs.alpha}|a song]] in it, ${"and more words ".repeat(12)}end.`;
  await addNote(`${long}\nSecond line.`, true, two);
  return facts;
}

/**
 * Put Testville in an invented region, so the Hall's place line reads "Test Hall …, Testville …, TS"
 * (HSA-379). With `townPublic` false, Testville is private: the line skips it and the region shows.
 */
export async function addRegionAboveTestville(fixture: ShowListFixture, options: { region?: string; townPublic?: boolean } = {}): Promise<{ region: string }> {
  const region = options.region ?? "TS";
  const regionId = await entity("PLACE");
  const kindId = await listValue("place_kinds", "name", "region");
  await row("places", ["id", "placeKindId", "parentId", "slug"], [regionId, kindId, null, `ts-region-${fixture.tag}`]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), regionId, region, 1]);
  const [town] = await query<{ id: number }>(`SELECT id FROM places WHERE slug = $1`, [`testville-${fixture.tag}`]);
  await query(`UPDATE places SET "parentId" = $1 WHERE id = $2`, [regionId, town.id]);
  if (options.townPublic === false) await query(`UPDATE entities SET "isPublic" = false WHERE id = $1`, [town.id]);
  return { region };
}
