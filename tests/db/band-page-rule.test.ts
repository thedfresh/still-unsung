import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { resolve } from "@/lib/data/addresses";
import { getBandEditData } from "@/lib/data/bands/edit";
import { getPublicBandPage, listPublicBandAddresses, publicBandExists } from "@/lib/data/public/band";
import { find } from "@/lib/data/search/find";
import { findWho } from "@/lib/data/shows/public-list-find";
import { resolveLinks } from "@/lib/data/text/render";
import { allOf, bandPageSql, bandPageWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity, freeDate, listValue } from "../support/show-builder";

// Which public bands have a page: Hunter's bands and the bands he performed with. A band that only
// shared a bill is named in plain text, with no page, no sitemap entry, no search hit and no link.

const db = getPrisma();
const tag = randomBytes(4).toString("hex");

const WITH_PAGE = ["hunters", "show", "set", "text"] as const;
const WITHOUT_PAGE = ["bill", "privateShow", "nothing", "privateBand"] as const;
type Kind = (typeof WITH_PAGE)[number] | (typeof WITHOUT_PAGE)[number];

const nameOf = (kind: Kind) => `Bandtest ${kind} ${tag}`;
const slugOf = (kind: Kind) => `bandtest-${kind.toLowerCase()}-${tag}`;
const ids = new Map<Kind, number>();
const idOf = (kind: Kind) => ids.get(kind) as number;

beforeAll(async () => {
  await resetDatabase(db);
  for (const kind of [...WITH_PAGE, ...WITHOUT_PAGE]) {
    const id = await entity("BAND", kind !== "privateBand");
    await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, nameOf(kind), slugOf(kind), kind === "hunters" || kind === "privateBand"]);
    ids.set(kind, id);
  }
  const date = await freeDate();
  const show = await addShow({ slug: `bandtest-show-${tag}`, ...date, bandId: idOf("show") });
  const hidden = await addShow({ slug: `bandtest-hidden-${tag}`, ...date, bandId: idOf("privateShow") });
  await query(`UPDATE entities SET "isPublic" = false WHERE id = $1`, [hidden]);
  const setType = await listValue("set_types", "name", `bandtest set ${tag}`, { displayName: "Set", includeInStats: true });
  await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "bandId", "updatedAt") VALUES ($1, $2, 9, $3, $4, now())`, [await entity("SET"), show, setType, idOf("set")]);
  await query(`INSERT INTO bill_entries (id, "showId", "actBandId", role, position, "updatedAt") VALUES ($1, $2, $3, 'OPENER', 1, now())`, [await entity("BILL_ENTRY"), show, idOf("bill")]);
  await query(`UPDATE entities SET "pageText" = 'Invented.' WHERE id = $1`, [idOf("text")]);
}, 60_000);

afterAll(async () => {
  await resetDatabase(db);
});

describe("a band's page follows from the band's records", () => {
  it.each(WITH_PAGE)("a band with a %s link has a page", async (kind) => {
    expect(await resolve(`/bands/${slugOf(kind)}`, db)).toMatchObject({ type: "record", kind: "Band", id: idOf(kind) });
    expect((await getPublicBandPage(slugOf(kind), db))?.name).toBe(nameOf(kind));
    expect(await publicBandExists(slugOf(kind), db)).toBe(true);
  });

  it.each(WITHOUT_PAGE)("a band with %s only has no page: a public one forwards to the band list", async (kind) => {
    expect(await resolve(`/bands/${slugOf(kind)}`, db)).toEqual(kind === "privateBand" ? { type: "not-found" } : { type: "redirect", status: 302, to: "/bands" });
    expect(await getPublicBandPage(slugOf(kind), db)).toBeNull();
    expect(await publicBandExists(slugOf(kind), db)).toBe(false);
  });

  it("the Prisma form and the SQL form agree on every band", async () => {
    const bands = [...ids.values()];
    const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT b.id FROM bands b WHERE b.id = ANY(${bands}::int[]) AND ${bandPageSql("b.id")}`);
    const byPrisma = await db.band.findMany({ where: allOf(bandPageWhere(), { id: { in: bands } }), select: { id: true } });
    const expected = new Set(WITH_PAGE.map(idOf));
    expect(new Set(rows.map((row) => row.id))).toEqual(expected);
    expect(new Set(byPrisma.map((row) => row.id))).toEqual(expected);
  });
});

describe("a band with no page is named, never linked or listed", () => {
  it("is not in the sitemap or a public search", async () => {
    const slugs = (await listPublicBandAddresses(db)).map((row) => row.slug);
    const found = (await find("Bandtest", db)).groups.find((group) => group.kind === "band")?.items.map((item) => item.label) ?? [];
    expect(new Set(slugs)).toEqual(new Set(WITH_PAGE.map(slugOf)));
    expect(new Set(found)).toEqual(new Set(WITH_PAGE.map(nameOf)));
  });

  it("still matches a show list's name filter, with no address, and is plain words in a wikilink", async () => {
    expect((await findWho(db, nameOf("bill"))).bands).toMatchObject([{ id: idOf("bill"), slug: null }]);
    const links = await resolveLinks(`[[band:${nameOf("bill")}]] and [[band:${nameOf("show")}]]`, db);
    expect(links.get(`[[band:${nameOf("bill")}]]`)?.path).toBeNull();
    expect(links.get(`[[band:${nameOf("show")}]]`)?.path).toBe(`/bands/${slugOf("show")}`);
  });

  it("has no link to a public page in the admin", async () => {
    expect((await getBandEditData(idOf("bill"), db))?.publicHref).toBeNull();
    expect((await getBandEditData(idOf("show"), db))?.publicHref).toBe(`/bands/${slugOf("show")}`);
  });
});
