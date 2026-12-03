import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { allOf, visibleWhere } from "@/lib/data/visibility/where";
import { isSingle, parsePeriod, periodText, type Period } from "@/lib/shows/period";
import { FAMILIES, pathFor, type AddressKind } from "./paths";

/** What a public path answers (architecture 2.6, P23). */
export type Resolved =
  | { type: "record"; kind: AddressKind; id: number; path: string }
  | { type: "redirect"; status: 301 | 302; to: string }
  | { type: "gone" }
  | { type: "range"; period: Period }
  | { type: "not-found" };

const NOT_FOUND: Resolved = { type: "not-found" };

/** Empty placeholders: each answers 302 to home, so the path stays free for a page later (Q13). */
const PLACEHOLDERS = new Set(["/hunter", "/blog", "/published-works", "/guides/deep-dives", "/guides/researchers"]);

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
    case "Band":
      return db.band.findFirst({ where: filter(visibleWhere("band")), select });
    case "Person":
      return db.person.findFirst({ where: filter(visibleWhere("person")), select });
    case "Source":
      return db.source.findFirst({ where: filter(visibleWhere("source")), select });
    case "GuidePage":
      return db.guidePage.findFirst({ where: filter(visibleWhere("guidePage")), select });
  }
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
  const target = record && pathFor(kind, record.slug);
  // A path that is the record's own path is never an old one: nothing to forward to.
  if (!target || target === path) return NOT_FOUND;
  return { type: "redirect", status: 301, to: target };
}

/**
 * Resolve a public path (architecture 2.6): the record, a 301 to its address today, a 410 for a
 * deleted record, a date range (`/shows/1978-07`) or not found. The proxy calls it before any
 * HTML is sent.
 */
export async function resolve(path: string, db: PrismaClient = getPrisma()): Promise<Resolved> {
  if (PLACEHOLDERS.has(path)) return { type: "redirect", status: 302, to: "/" };
  const parts = partsOf(path);
  if (!parts) return NOT_FOUND;
  const kind = (Object.keys(FAMILIES) as AddressKind[]).find((one) => FAMILIES[one] === parts.family);
  if (kind) {
    const record = await findRecord(db, kind, { slug: parts.slug });
    if (record) return { type: "record", kind, id: record.id, path };
  }
  const old = await resolveOld(db, path);
  if (old.type !== "not-found" || kind !== "Show") return old;
  // `/shows/<path>` is a show when a slug says so, otherwise a day, a month or a year.
  const period = parsePeriod(parts.slug);
  // One address per period: "1978--1978" is not a second way to write "1978".
  return period && isSingle(period) && periodText(period) === parts.slug ? { type: "range", period } : NOT_FOUND;
}
