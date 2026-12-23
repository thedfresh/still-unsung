import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { listPublicBands } from "@/lib/data/public/band";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { listPublicPeople } from "@/lib/data/public/person-list";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { personListParamsSchema } from "@/lib/validation/people-list";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import { parseQuery } from "@/lib/lists/query";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { seedPublicPlaces, type PublicPlaceFixture } from "../support/public-place-seed";
import { addSetlist, addShow, entity, listValue } from "../support/show-builder";

const db = getPrisma();

let tag: string;
let places: PublicPlaceFixture;

async function band(name: string, isHunterBand: boolean): Promise<number> {
  const id = await entity("BAND");
  await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, name, `${name.toLowerCase().replace(/ /g, "-")}`, isHunterBand]);
  return id;
}

async function person(name: string, key: string): Promise<number> {
  const id = await entity("PERSON");
  await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, name, key, key]);
  return id;
}

async function bill(showId: number, act: { bandId?: number; personId?: number }, role: string, position: number): Promise<void> {
  const id = await entity("BILL_ENTRY");
  await query(`INSERT INTO bill_entries (id, "showId", "actBandId", "actPersonId", role, position, "updatedAt") VALUES ($1, $2, $3, $4, $5::"BillRole", $6, now())`, [
    id,
    showId,
    act.bandId ?? null,
    act.personId ?? null,
    role,
    position,
  ]);
}

async function lineup(personId: number, bandId: number): Promise<void> {
  const id = await entity("LINEUP_ENTRY");
  await query(`INSERT INTO lineup_entries (id, "personId", "bandId", "dateCertainty", "updatedAt") VALUES ($1, $2, $3, 'PROBABLE', now())`, [id, personId, bandId]);
}

/**
 * Hunter's band plays four shows. Act A (a band) is on three of them and on one show that does not
 * count; act B (a person) is on one; a third band is on a bill with no Hunter act.
 */
async function seed() {
  const hunterBand = await band(`Hunter Band ${tag}`, true);
  const actA = await band(`Act Alpha ${tag}`, false);
  const lonely = await band(`Lonely Band ${tag}`, false);
  const idle = await band(`Idle Band ${tag}`, false);
  const hunter = await person(`Robert Hunter`, "robert-hunter");
  const solo = await person(`Solo Act ${tag}`, `solo-act-${tag}`);
  const idler = await person(`Idle Person ${tag}`, `idle-person-${tag}`);
  const writer = await person(`Credited Writer ${tag}`, `credited-writer-${tag}`);
  await lineup(hunter, hunterBand);
  await lineup(idler, idle);

  const s1 = await addShow({ slug: `1980-01-01-bill-${tag}`, year: 1980, month: 1, day: 1, bandId: hunterBand });
  const s2 = await addShow({ slug: `1980-02-01-bill-${tag}`, year: 1980, month: 2, day: 1, bandId: hunterBand });
  const s3 = await addShow({ slug: `1980-03-01-bill-${tag}`, year: 1980, month: 3, day: 1, bandId: hunterBand });
  const s4 = await addShow({ slug: `1980-04-01-bill-${tag}`, year: 1980, month: 4, day: 1, bandId: hunterBand, status: "SPURIOUS" });
  const s5 = await addShow({ slug: `1980-05-01-bill-${tag}`, year: 1980, month: 5, day: 1 });

  await bill(s1, { bandId: hunterBand }, "OPENER", 1);
  await bill(s1, { bandId: actA }, "HEADLINER", 2);
  await bill(s2, { bandId: hunterBand }, "HEADLINER", 1);
  await bill(s2, { bandId: actA }, "OPENER", 2);
  await bill(s3, { bandId: hunterBand }, "CO_BILL", 1);
  await bill(s3, { bandId: actA }, "CO_BILL", 2);
  await bill(s3, { personId: solo }, "HEADLINER", 3);
  await bill(s4, { bandId: hunterBand }, "OPENER", 1);
  await bill(s4, { bandId: actA }, "HEADLINER", 2);
  await bill(s5, { bandId: lonely }, "HEADLINER", 1);

  const kind = await listValue("work_kinds", "name", `song ${tag}`, { tickedByDefault: true });
  const work = await entity("WORK");
  await query(`INSERT INTO works (id, title, slug, "workKindId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [work, `Credit Song ${tag}`, `credit-song-${tag}`, kind]);
  const role = await listValue("credit_roles", "name", `words ${tag}`);
  await query(`INSERT INTO credits (id, "workId", "personId", "roleId", kind, "updatedAt") VALUES ($1, $2, $3, $4, 'AS_CREDITED', now())`, [await entity("CREDIT"), work, writer, role]);

  return {
    slugs: { hunterBand: `hunter-band-${tag}`, actA: `act-alpha-${tag}`, lonely: `lonely-band-${tag}`, idle: `idle-band-${tag}` },
    people: { solo: `solo-act-${tag}`, hunter: "robert-hunter", writer: `credited-writer-${tag}`, idler: `idle-person-${tag}` },
  };
}

let fixture: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  await resetDatabase(db);
  tag = randomBytes(4).toString("hex");
  fixture = await seed();
  places = await seedPublicPlaces();
});

describe("bill lines", () => {
  it("counts the shows that shared a bill with Hunter's act, and those where he opened for the act", async () => {
    // Three counted shows share a bill; the spurious one does not count. Hunter opened at one.
    const page = await getPublicBandPage(fixture.slugs.actA, db);
    expect(page?.bill).toMatchObject({ shared: 3, openedFor: 1 });
    expect(page?.bill.shows.filter((row) => row.openedFor)).toHaveLength(1);
    const hunter = await getPublicBandPage(fixture.slugs.hunterBand, db);
    expect(hunter?.bill.shared).toBe(0);
    // The page of an act that only shared a bill says so: Hunter did not sit in with it.
    expect([page?.billAct, hunter?.billAct]).toEqual([true, false]);
  });

  it("gives a person who was an act on a bill the same lines", async () => {
    const page = await getPublicPersonPage(fixture.people.solo, db);
    expect(page?.bill).toMatchObject({ shared: 1, openedFor: 0 });
  });

  it("reads the member's certainty from the lineup entry", async () => {
    const page = await getPublicBandPage(fixture.slugs.hunterBand, db);
    expect(page?.members[0]?.certainty).toBe("PROBABLE");
  });
});

describe("lists show only records with shows or credits", () => {
  it("leaves a band with no show out of the band list, and lists every act on a bill, bands and people", async () => {
    const list = await listPublicBands(db);
    const names = (rows: { slug: string | null }[]) => rows.map((row) => row.slug);
    expect(names([...list.main, ...list.other])).toEqual([fixture.slugs.hunterBand]);
    expect(names(list.sitIn)).toEqual([]);
    expect(list.acts.map((act) => [act.kind, act.slug, act.shared])).toEqual([
      ["Band", fixture.slugs.actA, 3],
      ["Person", fixture.people.solo, 1],
    ]);
    await query(`UPDATE entities SET "isPublic" = false WHERE id = (SELECT id FROM people WHERE slug = $1)`, [fixture.people.solo]);
    expect(names((await listPublicBands(db)).acts)).toEqual([fixture.slugs.actA]);
    expect(names(list.acts)).not.toContain(fixture.slugs.lonely);
    expect(names(list.acts)).not.toContain(fixture.slugs.idle);
  });

  it("includes Robert Hunter and a credited person, and leaves out a person with neither a show nor a credit", async () => {
    const list = await listPublicPeople(parseQuery(personListParamsSchema, { who: "all" }), db);
    const slugs = list.rows.map((row) => row.slug);
    expect(slugs).toContain(fixture.people.hunter);
    expect(slugs).toContain(fixture.people.writer);
    expect(slugs).not.toContain(fixture.people.idler);
    expect(slugs).not.toContain(fixture.people.solo);
  });

  it("lists a person recorded only by a vocal entry at a counted show", async () => {
    const guest = await person(`Vocal Guest ${tag}`, `vocal-guest-${tag}`);
    const show = await addShow({ slug: `1980-06-01-vocal-${tag}`, year: 1980, month: 6, day: 1 });
    const { segmentIds } = await addSetlist(show, await listValue("set_types", "name", `set ${tag}`, { displayName: "Set", includeInStats: true }), [{ workId: null }]);
    await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") VALUES ($1, $2, $3, 'LEAD', now())`, [await entity("VOCAL_ENTRY"), segmentIds[0], guest]);
    const list = await listPublicPeople(parseQuery(personListParamsSchema, { who: "all" }), db);
    expect(list.rows.map((row) => row.slug)).toContain(`vocal-guest-${tag}`);
  });

  it("lists a place only when shows were counted at it or inside it, at every level of the tree", async () => {
    const empty = await entity("PLACE");
    const kind = await listValue("place_kinds", "name", "hall");
    await query(`INSERT INTO places (id, "placeKindId", slug, "updatedAt") VALUES ($1, $2, $3, now())`, [empty, kind, `empty-hall-${tag}`]);
    await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [await entity("PLACE_NAME"), empty, `Empty Hall ${tag}`]);
    const venues = await listPublicPlaces(parseQuery(placeListParamsSchema, { q: tag }), db);
    expect(venues.rows.map((row) => row.slug)).not.toContain(`empty-hall-${tag}`);
    expect(venues.roots.map((row) => row.slug)).toEqual([places.slugs.country]);
    // The page of a place with no show still exists; the page of the city lists its venues, with counts.
    expect(await getPublicPlacePage(`empty-hall-${tag}`, db)).not.toBeNull();
    const city = await getPublicPlacePage(places.slugs.city, db);
    expect(city?.children.map((row) => row.slug).sort()).toEqual([places.slugs.club, places.slugs.hall].sort());
  });
});
