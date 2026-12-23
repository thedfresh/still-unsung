import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { allOf, visibleWhere } from "@/lib/data/visibility/where";
import { bandPageWhere } from "@/lib/data/visibility/band-page";
import { personPageWhere } from "@/lib/data/visibility/person-page";
import { parsePeriod, periodPath, periodText, type Period } from "@/lib/shows/period";
import { FAMILIES, addressOf, type AddressKind } from "./paths";

/** What a public path answers. */
export type Resolved =
  | { type: "record"; kind: AddressKind; id: number; path: string }
  | { type: "redirect"; status: 301 | 302; to: string }
  | { type: "gone" }
  | { type: "range"; period: Period }
  | { type: "not-found" };

const NOT_FOUND: Resolved = { type: "not-found" };

/**
 * Empty placeholders: each answers 302 to home, so the path stays free for a page later.
 */
const PLACEHOLDERS = new Set(["/hunter", "/blog", "/published-works", "/guides/deep-dives", "/guides/researchers"]);

/** The old site's other pages: `/beta` moved home for good; `/design` is gone (it is an admin page now). */
const OLD_PAGES: ReadonlyMap<string, Resolved> = new Map<string, Resolved>([
  ["/beta", { type: "redirect", status: 301, to: "/" }],
  ["/design", { type: "gone" }],
]);

/** The old site's bare indexes, and the people list this site had: each answers one 301 to the list that replaces it. */
const OLD_INDEXES: ReadonlyMap<string, string> = new Map([
  ["/event", "/shows"],
  ["/song", "/songs"],
  ["/venue", "/places"],
  ["/band", "/bands"],
  ["/musician", "/bands"],
  ["/people", "/bands"],
]);

/** The family of each `Entity.kind` that has a path. */
const KIND_OF_ENTITY: Record<string, AddressKind> = {
  SHOW: "Show",
  WORK: "Work",
  PLACE: "Place",
  BAND: "Band",
  PERSON: "Person",
  SOURCE: "Source",
  GUIDE_PAGE: "GuidePage",
};

/** The `/family/slug` parts of a path, or null for any other shape. */
function partsOf(path: string): { family: string; slug: string } | null {
  const match = /^\/([^/]+)\/([^/]+)$/.exec(path);
  return match ? { family: `/${match[1]}`, slug: match[2] } : null;
}

interface Found {
  id: number;
  slug: string | null;
}

/** The public record of a kind that matches `where` (a slug or an ID), or null. */
async function findRecord(db: PrismaClient, kind: AddressKind, where: object): Promise<Found | null> {
  const filter = (visible: object) => allOf(visible, where);
  const select = { id: true, slug: true };
  switch (kind) {
    case "Show":
      return db.show.findFirst({ where: filter(visibleWhere("show")), select });
    case "Work":
      return db.work.findFirst({ where: filter(visibleWhere("work")), select });
    case "Place":
      return db.place.findFirst({ where: filter(visibleWhere("place")), select });
    // A public band or person that did not perform with Hunter has no page (HSA-633).
    case "Band":
      return db.band.findFirst({ where: filter(bandPageWhere()), select });
    case "Person":
      return db.person.findFirst({ where: filter(personPageWhere()), select });
    case "Source":
      return db.source.findFirst({ where: filter(visibleWhere("source")), select });
    case "GuidePage":
      return db.guidePage.findFirst({ where: filter(visibleWhere("guidePage")), select });
  }
}

/**
 * The answer for a public band or person with no page (`bandPageWhere`, `personPageWhere`): a band
 * and an act on a bill go to the bands, a writer to the songs. It is a 302, because the page comes
 * back when a show gets the record.
 * Any other person with no page (a taper, a contributor) is not found.
 */
async function resolveNoPage(db: PrismaClient, kind: AddressKind, where: { id: number } | { slug: string }): Promise<Resolved> {
  if (kind === "Band") return (await db.band.count({ where: allOf(visibleWhere("band"), where) })) > 0 ? { type: "redirect", status: 302, to: "/bands" } : NOT_FOUND;
  if (kind !== "Person") return NOT_FOUND;
  const person = await db.person.findFirst({
    where: allOf(visibleWhere("person"), where),
    select: {
      credits: { where: allOf(visibleWhere("credit"), { work: visibleWhere("work") }), take: 1, select: { id: true } },
      billEntries: { where: visibleWhere("billEntry"), take: 1, select: { id: true } },
    },
  });
  const to = person?.credits.length ? "/songs" : person?.billEntries.length ? "/bands" : null;
  return to ? { type: "redirect", status: 302, to } : NOT_FOUND;
}

/**
 * The answer for an old path. Every row of `Address` points at the record itself, so the answer
 * is one hop, however often the record was renamed. A row with no record is a deleted record: 410.
 */
async function resolveOld(db: PrismaClient, path: string): Promise<Resolved> {
  const row = await db.address.findUnique({ where: { path }, select: { entity: { select: { id: true, kind: true } } } });
  if (!row) return NOT_FOUND;
  if (!row.entity) return { type: "gone" };
  const kind = KIND_OF_ENTITY[row.entity.kind];
  if (!kind) return NOT_FOUND;
  const record = await findRecord(db, kind, { id: row.entity.id });
  if (!record) return resolveNoPage(db, kind, { id: row.entity.id });
  const target = record && addressOf(kind, record.slug);
  // A path that is the record's own path is never an old one: nothing to forward to.
  if (!target || target === path) return NOT_FOUND;
  return { type: "redirect", status: 301, to: target };
}

/**
 * The old site's numeric show address, `/shows/<old id>`: one 301 to the show the import made from
 * that old row (`legacyId` "events:<id>"). Not found when no public show has that old id.
 */
async function resolveOldId(db: PrismaClient, oldId: string): Promise<Resolved> {
  const show = await db.show.findFirst({
    where: allOf(visibleWhere("show"), { legacyId: `events:${oldId}` }),
    orderBy: { id: "asc" },
    select: { slug: true },
  });
  const target = show && addressOf("Show", show.slug);
  return target ? { type: "redirect", status: 301, to: target } : NOT_FOUND;
}

/**
 * Resolve a public path: the record, a 301 to its address today, a 410 for a
 * deleted record, a date range (`/shows/1978-07`) or not found. The proxy calls it before any
 * HTML is sent.
 */
export async function resolve(path: string, db: PrismaClient = getPrisma()): Promise<Resolved> {
  if (PLACEHOLDERS.has(path)) return { type: "redirect", status: 302, to: "/" };
  const oldPage = OLD_PAGES.get(path);
  if (oldPage) return oldPage;
  const index = OLD_INDEXES.get(path);
  if (index) return { type: "redirect", status: 301, to: index };
  const parts = partsOf(path);
  if (!parts) return NOT_FOUND;
  const kind = (Object.keys(FAMILIES) as AddressKind[]).find((one) => FAMILIES[one] === parts.family);
  if (kind) {
    const record = await findRecord(db, kind, { slug: parts.slug });
    // A record with a fixed address of its own (the about page) answers its family path with one 301.
    const own = record && addressOf(kind, record.slug);
    if (record && own && own !== path) return { type: "redirect", status: 301, to: own };
    if (record) return { type: "record", kind, id: record.id, path };
  }
  const old = await resolveOld(db, path);
  if (old.type === "not-found" && (kind === "Band" || kind === "Person")) return resolveNoPage(db, kind, { slug: parts.slug });
  if (old.type !== "not-found" || kind !== "Show") return old;
  // `/shows/<path>` is a show when a slug says so, otherwise a period: a day, a month, a year or a
  // range (HSA-631). One address per period: another way to write it ("1977--1979", "1978--1978")
  // answers one 301 to its own text ("1977-1979", "1978").
  const period = parsePeriod(parts.slug);
  if (period) return periodText(period) === parts.slug ? { type: "range", period } : { type: "redirect", status: 301, to: periodPath(period) };
  // Last, the old numeric form. A number that is also a year ("1978") is the year.
  return /^\d+$/.test(parts.slug) ? resolveOldId(db, parts.slug) : NOT_FOUND;
}
