import { randomBytes, randomInt } from "node:crypto";
import { query } from "./auth-fixtures";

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
  /** A private spelling of Alpha: it finds the song, but never shows. */
  matchSpelling: string;
  /** Text that must never appear on a page. */
  secret: string[];
}

async function entity(kind: string, isPublic = true): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind, "isPublic") VALUES ($1::"EntityKind", $2) RETURNING id`, [kind, isPublic]))[0].id;
}

async function row(table: string, columns: string[], values: unknown[], stamp = true): Promise<number> {
  const names = [...columns.map((c) => `"${c}"`), ...(stamp ? ['"updatedAt"'] : [])].join(", ");
  const marks = [...values.map((_, i) => `$${i + 1}`), ...(stamp ? ["now()"] : [])].join(", ");
  return (await query<{ id: number }>(`INSERT INTO "${table}" (${names}) VALUES (${marks}) RETURNING id`, values))[0].id;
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

async function work(title: string, slug: string | null, workKindId: number, over: { isPublic?: boolean; other?: string[]; match?: string[] } = {}): Promise<number> {
  const id = await entity("WORK", over.isPublic ?? true);
  await row("works", ["id", "title", "slug", "workKindId", "otherNames", "matchSpellings"], [id, title, slug, workKindId, over.other ?? [], over.match ?? []]);
  return id;
}

interface ShowSpec {
  slug: string;
  month: number | null;
  day: number | null;
  bandId: number;
  placeId?: number | null;
  status?: string;
  isPublic?: boolean;
  legacy?: string;
}

async function show(year: number, spec: ShowSpec): Promise<number> {
  const id = await entity("SHOW", spec.isPublic ?? true);
  await query(
    `INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "bandId", "placeId", status, "legacyData", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::"ShowStatus", $9, now())`,
    [id, spec.slug, year, spec.month, spec.day, spec.bandId, spec.placeId ?? null, spec.status ?? "TOOK_PLACE", spec.legacy ? JSON.stringify({ note: spec.legacy }) : null],
  );
  return id;
}

type Song = { workId: number; extent?: string; joins?: boolean; isPublic?: boolean };

async function setlist(showId: number, setTypeId: number, songs: Song[]): Promise<number> {
  const setId = await entity("SET");
  await row("sets", ["id", "showId", "position", "setTypeId"], [setId, showId, 1, setTypeId]);
  for (const [i, song] of songs.entries()) {
    const id = await entity("SEGMENT", song.isPublic ?? true);
    await query(
      `INSERT INTO segments (id, "setId", "sortKey", "workId", extent, "joinsNext", "updatedAt") VALUES ($1, $2, $3, $4, $5::"Extent", $6::"Join", now())`,
      [id, setId, String.fromCharCode(97 + i), song.workId, song.extent ?? "COMPLETE", song.joins ? "RUNS_INTO" : "STOPS"],
    );
  }
  return setId;
}

export async function seedShowList(options: { year?: number; on?: { month: number; day: number } } = {}): Promise<ShowListFixture> {
  const tag = randomBytes(4).toString("hex");
  const year = options.year ?? randomInt(1100, 2900);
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
  const secret = { band: `PRIVATE-BAND-${tag}`, work: `PRIVATE-WORK-${tag}`, segment: `PRIVATE-SEGMENT-WORK-${tag}`, legacy: `LEGACY-DATA-${tag}`, match: `ALFAMATCH${tag}` };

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

  const alpha = await work(names.alpha, slugs.alpha, workKindId, { other: [names.otherAlpha], match: [secret.match] });
  const beta = await work(names.beta, `beta-song-${tag}`, workKindId);
  const gamma = await work(names.gamma, null, workKindId);
  const hidden = await work(secret.work, `private-work-${tag}`, workKindId, { isPublic: false });
  const hiddenSegmentWork = await work(secret.segment, null, workKindId);

  const shows = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, `${year}-list-test-${n}-${tag}`])) as ShowListFixture["shows"];
  const ids: Record<number, number> = {};
  ids[1] = await show(year, { slug: shows[1], month: null, day: null, bandId: bandB });
  ids[2] = await show(year, { slug: shows[2], month: 3, day: 1, bandId: bandA, placeId: hall, legacy: secret.legacy });
  ids[3] = await show(year, { slug: shows[3], month: on.month, day: on.day, bandId: bandB, placeId: club });
  ids[4] = await show(year, { slug: shows[4], month: 5, day: 20, bandId: bandC, placeId: hall });
  ids[5] = await show(year, { slug: shows[5], month: 7, day: null, bandId: bandA, placeId: hall });
  ids[6] = await show(year, { slug: shows[6], month: 8, day: 1, bandId: bandA, placeId: hall, status: "CANCELED" });
  ids[7] = await show(year, { slug: shows[7], month: 9, day: 1, bandId: bandA, isPublic: false });

  await setlist(ids[2], setTypeId, [
    { workId: alpha, joins: true },
    { workId: beta },
    { workId: gamma, extent: "FRAGMENT" },
    { workId: hiddenSegmentWork, isPublic: false },
    { workId: hidden },
  ]);
  await setlist(ids[3], setTypeId, [{ workId: beta }]);
  await setlist(ids[4], setTypeId, [{ workId: alpha, extent: "PARTIAL" }]);
  await setlist(ids[5], setTypeId, [{ workId: alpha, extent: "FRAGMENT" }]);
  await setlist(ids[6], setTypeId, [{ workId: alpha }]);
  await setlist(ids[7], setTypeId, [{ workId: alpha }]);

  const jane = await person(names.jane, `jane-member-${tag}`);
  await row("lineup_entries", ["id", "personId", "bandId"], [await entity("LINEUP_ENTRY"), jane, bandA]);
  const gus = await person(names.gus, `gus-visitor-${tag}`);
  await row("lineup_entries", ["id", "personId", "showId"], [await entity("LINEUP_ENTRY"), gus, ids[4]]);

  return { tag, year, on: `${String(on.month).padStart(2, "0")}-${String(on.day).padStart(2, "0")}`, names, slugs, shows, matchSpelling: secret.match, secret: Object.values(secret) };
}
