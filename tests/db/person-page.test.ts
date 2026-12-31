import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { resolve } from "@/lib/data/addresses";
import { getPersonEditData } from "@/lib/data/people/edit";
import { getPublicPersonPage, listPublicPersonAddresses } from "@/lib/data/public/person";
import { getPublicShow } from "@/lib/data/public/show";
import { find } from "@/lib/data/search/find";
import { suggest } from "@/lib/data/search/suggest";
import { resolveLinks } from "@/lib/data/text/render";
import { allOf, performerPageWhere, personPageSql, personPageWhere } from "@/lib/data/visibility";
import { findWho } from "@/lib/data/shows/public-list-find";
import { getPrisma } from "@/lib/db";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, freeDate, listValue, songWorkKind } from "../support/show-builder";

// Which public people have a page (HSA-633): the people who performed with Hunter. A person who
// only wrote a song, shared a bill, taped or contributed is named in plain text, with no page, no
// sitemap entry, no search hit and no link.

const db = getPrisma();
const tag = randomBytes(4).toString("hex");

/** The kinds of person seeded: each link that gives a page, and the people who have none. */
const WITH_PAGE = ["lineup", "vocal", "singer", "text"] as const;
const WITHOUT_PAGE = ["credit", "bill", "reference", "taper", "contributor", "privateLineup", "privateSourceReference", "privatePerson", "nothing"] as const;
type Kind = (typeof WITH_PAGE)[number] | (typeof WITHOUT_PAGE)[number];

const nameOf = (kind: Kind) => `Pagetest ${kind} ${tag}`;
const slugOf = (kind: Kind) => `pagetest-${kind.toLowerCase()}-${tag}`;

const ids = new Map<Kind, number>();
let showSlug: string;

async function person(kind: Kind, isPublic = true): Promise<number> {
  const id = await entity("PERSON", isPublic);
  await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $3, now())`, [id, nameOf(kind), slugOf(kind)]);
  ids.set(kind, id);
  return id;
}

async function source(isPublic: boolean): Promise<number> {
  const id = await entity("SOURCE", isPublic);
  const kind = await listValue("source_kinds", "name", "book");
  await query(`INSERT INTO sources (id, key, title, "sourceKindId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, `key-${id}`, `Pagetest Book ${id}`, kind]);
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  for (const kind of [...WITH_PAGE, ...WITHOUT_PAGE]) await person(kind, kind !== "privatePerson");
  const id = (kind: Kind) => ids.get(kind) as number;

  const date = await freeDate();
  showSlug = `pagetest-show-${tag}`;
  const show = await addShow({ slug: showSlug, ...date });
  const workKind = await songWorkKind();
  const work = await entity("WORK");
  await query(`INSERT INTO works (id, title, slug, "workKindId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [work, `Pagetest Song ${tag}`, `pagetest-song-${tag}`, workKind]);
  const setType = await listValue("set_types", "name", `pagetest set ${tag}`, { displayName: "Set", includeInStats: true });
  const { segmentIds } = await addSetlist(show, setType, [{ workId: work }]);

  // Played: a lineup entry on the show. A private one gives no page.
  await query(`INSERT INTO lineup_entries (id, "personId", "showId", "updatedAt") VALUES ($1, $2, $3, now())`, [await entity("LINEUP_ENTRY"), id("lineup"), show]);
  await query(`INSERT INTO lineup_entries (id, "personId", "showId", "updatedAt") VALUES ($1, $2, $3, now())`, [await entity("LINEUP_ENTRY", false), id("privateLineup"), show]);
  // Sang: a vocal entry on a segment.
  await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") VALUES ($1, $2, $3, 'LEAD', now())`, [await entity("VOCAL_ENTRY"), segmentIds[0], id("vocal")]);
  // Wrote: a credit on the work.
  const role = await listValue("credit_roles", "name", `words ${tag}`);
  await query(`INSERT INTO credits (id, "workId", "personId", "roleId", kind, "updatedAt") VALUES ($1, $2, $3, $4, 'AS_CREDITED', now())`, [await entity("CREDIT"), work, id("credit"), role]);
  // A default singer of the work.
  await query(`INSERT INTO work_singers (id, "workId", "personId", "updatedAt") VALUES ($1, $2, $3, now())`, [await entity("WORK_SINGER"), work, id("singer")]);
  // An act on the bill.
  await query(`INSERT INTO bill_entries (id, "showId", "actPersonId", role, position, "updatedAt") VALUES ($1, $2, $3, 'OPENER', 1, now())`, [await entity("BILL_ENTRY"), show, id("bill")]);
  // The subject of a reference from a public source; one from a private source gives no page.
  const about = await listValue("reference_kinds", "name", `main subject ${tag}`);
  for (const [kind, isPublic] of [["reference", true], ["privateSourceReference", false]] as const) {
    await query(`INSERT INTO "references" (id, "fromId", "toId", "referenceKindId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [await entity("REFERENCE"), await source(isPublic), id(kind), about]);
  }
  // Page text.
  await query(`UPDATE entities SET "pageText" = $1 WHERE id = $2`, [`Pagetest text ${tag}.`, id("text")]);
  // Taped the show's recording; contributed a citation on the show.
  await query(`INSERT INTO recordings (id, "showId", "taperId", "updatedAt") VALUES ($1, $2, $3, now())`, [await entity("RECORDING"), show, id("taper")]);
  await query(`INSERT INTO citations ("entityId", "contributorId", "updatedAt") VALUES ($1, $2, now())`, [show, id("contributor")]);
  // The private person has a lineup entry: still no page.
  await query(`INSERT INTO lineup_entries (id, "personId", "showId", "updatedAt") VALUES ($1, $2, $3, now())`, [await entity("LINEUP_ENTRY"), id("privatePerson"), show]);
}, 60_000);

afterAll(async () => {
  await resetDatabase(db);
});

/** The seeded people the Prisma form gives a page. */
async function withPageByPrisma(): Promise<Set<number>> {
  const rows = await db.person.findMany({ where: allOf(personPageWhere(), { id: { in: [...ids.values()] } }), select: { id: true } });
  return new Set(rows.map((row) => row.id));
}

describe("a person's page follows from the person's links", () => {
  it("the short rule for people found performing agrees with the whole rule", async () => {
    // A member of a band, the usual lineup entry.
    const member = await entity("PERSON");
    await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, 'Pagetest member', $2, $2, now())`, [member, `pagetest-member-${tag}`]);
    const band = await entity("BAND");
    await query(`INSERT INTO bands (id, name, slug, "updatedAt") VALUES ($1, 'Pagetest Band', $2, now())`, [band, `pagetest-band-${tag}`]);
    await query(`INSERT INTO lineup_entries (id, "personId", "bandId", "updatedAt") VALUES ($1, $2, $3, now())`, [await entity("LINEUP_ENTRY"), member, band]);
    const performers = [member, ...(["lineup", "vocal", "singer", "privatePerson"] satisfies Kind[]).flatMap((kind) => ids.get(kind) ?? [])];
    const read = async (where: Prisma.PersonWhereInput) => (await db.person.findMany({ where: allOf(where, { id: { in: performers } }), select: { id: true }, orderBy: { id: "asc" } })).map((row) => row.id);
    expect(performers).toHaveLength(5);
    const paged = await read(performerPageWhere());
    expect(paged).toContain(member);
    expect(paged).toEqual(await read(personPageWhere()));
  });

  it.each(WITH_PAGE)("a person with a %s link keeps the page", async (kind) => {
    expect(await resolve(`/people/${slugOf(kind)}`, db)).toMatchObject({ type: "record", kind: "Person", id: ids.get(kind) });
    expect((await getPublicPersonPage(slugOf(kind), db))?.name).toBe(nameOf(kind));
  });

  it.each(WITHOUT_PAGE)("a person who is %s only has no page", async (kind) => {
    // A writer's address goes to the songs and an act's to the bands; any other answers 404.
    const to = ({ credit: "/songs", bill: "/bands" } as Partial<Record<Kind, string>>)[kind];
    expect(await resolve(`/people/${slugOf(kind)}`, db)).toEqual(to ? { type: "redirect", status: 302, to } : { type: "not-found" });
    expect(await getPublicPersonPage(slugOf(kind), db)).toBeNull();
  });

  it("an old address of a writer goes straight to the songs", async () => {
    await db.address.create({ data: { path: `/musician/old-writer-${tag}`, entityId: ids.get("credit") as number } });
    expect(await resolve(`/musician/old-writer-${tag}`, db)).toEqual({ type: "redirect", status: 302, to: "/songs" });
  });

  it("Robert Hunter always has a page: every listed show is one he played", async () => {
    const id = await entity("PERSON");
    await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, 'Robert Hunter', $2, 'robert-hunter', now())`, [id, HUNTER_KEY]);
    expect(await resolve("/people/robert-hunter", db)).toMatchObject({ type: "record", id });
    const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT p.id FROM people p WHERE p.id = ${id} AND ${personPageSql("p.id")}`);
    expect(rows).toEqual([{ id }]);
    await query(`DELETE FROM entities WHERE id = $1`, [id]);
  });

  it("the Prisma form and the SQL form agree on every person", async () => {
    const people = [...ids.values()];
    const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT p.id FROM people p WHERE p.id = ANY(${people}::int[]) AND ${personPageSql("p.id")}`);
    const bySql = new Set(rows.map((row) => row.id));
    expect(bySql).toEqual(await withPageByPrisma());
    expect(bySql).toEqual(new Set(WITH_PAGE.map((kind) => ids.get(kind))));
  });
});

describe("a person with no page is named, never linked or listed", () => {
  it("is not in the sitemap", async () => {
    const slugs = (await listPublicPersonAddresses(db)).map((row) => row.slug);
    for (const kind of WITH_PAGE) expect(slugs, kind).toContain(slugOf(kind));
    for (const kind of WITHOUT_PAGE) expect(slugs, kind).not.toContain(slugOf(kind));
  });

  it("is not a public search result or suggestion", async () => {
    const found = await find(`Pagetest`, db);
    const people = found.groups.find((group) => group.kind === "person")?.items.map((item) => item.label) ?? [];
    const suggested = (await suggest(`Pagetest taper ${tag}`, db)).items.map((item) => item.label);
    for (const kind of WITH_PAGE) expect(people, kind).toContain(nameOf(kind));
    for (const kind of WITHOUT_PAGE) expect(people, kind).not.toContain(nameOf(kind));
    expect(suggested).not.toContain(nameOf("taper"));
  });

  it("still matches a show list's name filter, with no address", async () => {
    const found = await findWho(db, nameOf("taper"));
    expect(found.people).toEqual([{ id: ids.get("taper"), name: nameOf("taper"), slug: null }]);
    expect((await findWho(db, nameOf("lineup"))).people.map((row) => row.slug)).toEqual([slugOf("lineup")]);
  });

  it("is plain words in a wikilink", async () => {
    const links = await resolveLinks(`[[person:${nameOf("taper")}]] and [[person:${nameOf("lineup")}]]`, db);
    expect(links.get(`[[person:${nameOf("taper")}]]`)).toEqual({ label: nameOf("taper"), path: null });
    expect(links.get(`[[person:${nameOf("lineup")}]]`)?.path).toBe(`/people/${slugOf("lineup")}`);
  });

  it("still shows as the taper of the recording, as a name with no address", async () => {
    const show = await getPublicShow(showSlug, db);
    expect(show?.recordings.map((recording) => recording.taper)).toEqual([nameOf("taper")]);
  });

  it("has no link to a public page in the admin", async () => {
    expect((await getPersonEditData(ids.get("taper") as number, db))?.publicHref).toBeNull();
    expect((await getPersonEditData(ids.get("lineup") as number, db))?.publicHref).toBe(`/people/${slugOf("lineup")}`);
  });
});
