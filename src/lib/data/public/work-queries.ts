import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PAGE_TEXT, PUBLIC_ENTITY_ROW, visibleWhere } from "@/lib/data/visibility";
import { DATE_PARTS, JOIN, NAMED } from "./selects";

/**
 * The queries behind the public song page (HSA-252). Each function is one query, so the count does
 * not depend on the number of credits, versions or sources. Every select is explicit and lists
 * only public fields: never `matchSpellings` (item 142), never a version's or a variant's wording
 * (item 88), never a passage's text or label. The other names come from `getPublicWork`.
 */
const WORK_LINK = { select: { id: true, title: true, slug: true, ...ENTITY_FLAG } } as const;
const DATE = {
  ...DATE_PARTS,
} as const;

/** The work's own fields and what hangs from it, by slug. Null when no public work has the slug. */
export function loadPublicWorkRow(db: PrismaClient, slug: string) {
  return db.work.findFirst({
    ...JOIN,
    where: { slug, ...visibleWhere("work") },
    select: {
      id: true,
      slug: true,
      title: true,
      titleStatus: true,
      traditional: true,
      defaultDelivery: true,
      suiteStructure: true,
      displayVersionId: true,
      updatedAt: true,
      ...PAGE_TEXT,
      ...DATE,
      workKind: { select: { name: true } },
      writtenForCertainty: true,
      writtenForBand: NAMED,
      writtenForPerson: NAMED,
      credits: {
        where: { ...visibleWhere("credit"), person: visibleWhere("person") },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, kind: true, certainty: true, passageId: true, role: { select: { name: true } }, person: { select: { name: true } } },
      },
      defaultSingers: {
        where: visibleWhere("workSinger"),
        orderBy: { id: "asc" },
        select: { id: true, person: NAMED },
      },
      suiteParts: {
        where: { ...visibleWhere("suitePart"), partWork: visibleWhere("work") },
        orderBy: { position: "asc" },
        select: { id: true, partWork: WORK_LINK },
      },
      partOfSuites: {
        where: { ...visibleWhere("suitePart"), suiteWork: visibleWhere("work") },
        orderBy: { id: "asc" },
        select: { id: true, suiteWork: WORK_LINK },
      },
    },
  });
}

/** The public versions of the work with their public variants. No wording is selected. */
export function loadPublicVersions(db: PrismaClient, workId: number) {
  return db.version.findMany({
    ...JOIN,
    where: { workId, ...visibleWhere("version") },
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      displayName: true,
      versionOf: true,
      ...DATE,
      firstKnownFromCertainty: true,
      firstKnownFrom: NAMED,
      firstKnownFromBand: NAMED,
      variants: {
        where: visibleWhere("variant"),
        orderBy: { id: "asc" },
        select: { id: true, name: true, firstKnownFrom: NAMED, firstKnownFromBand: NAMED },
      },
    },
  });
}

/** The public sources that carry the work (albums, books), with their place and the version carried. */
export function loadSourceContents(db: PrismaClient, workId: number) {
  return db.sourceWork.findMany({
    ...JOIN,
    where: { workId, ...visibleWhere("sourceWork"), source: visibleWhere("source") },
    orderBy: { id: "asc" },
    select: {
      id: true,
      place: true,
      versionId: true,
      source: { select: { id: true, title: true, ...DATE, sourceKind: { select: { name: true } } } },
    },
  });
}

/** Other works that say they are part of this one, or that this one is part of ("part of" references). */
export function loadPartOfReferences(db: PrismaClient, workId: number) {
  return db.reference.findMany({
    ...JOIN,
    where: {
      ...visibleWhere("reference"),
      referenceKind: { ruleKey: "part-of" },
      OR: [{ toId: workId, from: { ...PUBLIC_ENTITY_ROW, kind: "WORK" } }, { fromId: workId, to: { ...PUBLIC_ENTITY_ROW, kind: "WORK" } }],
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      fromId: true,
      certainty: true,
      ...DATE,
      from: { select: { work: WORK_LINK } },
      to: { select: { work: WORK_LINK } },
    },
  });
}

/** The work's outside links (an ID in another system with a web address). Only verified IDs are stored. */
export function loadWorkLinks(db: PrismaClient, workId: number) {
  return db.externalId.findMany({
    ...JOIN,
    where: { entityId: workId, isActive: true, linkSystem: { urlTemplate: { not: null } } },
    orderBy: { id: "asc" },
    select: { value: true, linkSystem: { select: { name: true, urlTemplate: true, purpose: true } } },
  });
}

/** True when a public work has this slug: one small query, for the proxy's 404. */
export async function publicWorkExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.work.count({ where: { slug, ...visibleWhere("work") } })) > 0;
}

export type PublicWorkRow = NonNullable<Awaited<ReturnType<typeof loadPublicWorkRow>>>;
export type PublicVersionRow = Awaited<ReturnType<typeof loadPublicVersions>>[number];
export type SourceContentRow = Awaited<ReturnType<typeof loadSourceContents>>[number];
export type PartOfRow = Awaited<ReturnType<typeof loadPartOfReferences>>[number];
export type WorkLinkRow = Awaited<ReturnType<typeof loadWorkLinks>>[number];
