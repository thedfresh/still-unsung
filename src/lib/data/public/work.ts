import { cache } from "react";
import { externalAddress } from "@/lib/external-address";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import type { PublicDateParts } from "./show-types";
import {
  loadPartOfReferences,
  loadPublicVersions,
  loadPublicWorkRow,
  loadSourceContents,
  loadWorkLinks,
  publicWorkExists as workExists,
  type PartOfRow,
  type PublicVersionRow,
  type PublicWorkRow,
  type SourceContentRow,
  type WorkLinkRow,
} from "./work-queries";
import type { PublicOuterLink, PublicSourceContent, PublicSuite, PublicVersion, PublicWorkLink, PublicWorkPage } from "./work-types";
import { isShown, publicName, visibleWhere, type Shown } from "@/lib/data/visibility";

/** The shape of a public work. Every value is safe to show. */
export interface PublicWork {
  id: number;
  title: string;
  /** The other names listed on the page ("also known as"): only those switched on. */
  alsoKnownAs: string[];
}

/**
 * One public work. The select lists its fields. It never reads `matchSpellings` (private, item 142)
 * and never lists an other name that is not switched on to show on the page.
 */
export async function getPublicWork(id: number, db: PrismaClient = getPrisma()): Promise<PublicWork | null> {
  const row = await db.work.findFirst({
    where: { id, ...visibleWhere("work") },
    select: { id: true, title: true, otherNames: true, shownOtherNames: true },
  });
  if (!row) return null;
  // A shown name must also be in the other names; keep the order of the other names.
  const shown = new Set(row.shownOtherNames);
  return { id: row.id, title: row.title, alsoKnownAs: row.otherNames.filter((name) => shown.has(name)) };
}

type DateRow = PublicDateParts;

export function dateOf(row: DateRow): PublicDateParts {
  const { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten, dateCertainty } = row;
  return { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten, dateCertainty };
}

function workLink(work: { id: number; title: string; slug: string | null; entity: Shown["entity"] }): PublicWorkLink {
  return isShown(work) ? { id: work.id, title: work.title, slug: work.slug } : { id: work.id, title: null, slug: null };
}

function buildVersions(rows: PublicVersionRow[], usualId: number | null, contents: SourceContentRow[]): PublicVersion[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.displayName || row.name,
    of: row.versionOf,
    usual: row.id === usualId,
    date: dateOf(row),
    firstKnownFrom: publicName(row.firstKnownFrom) ?? publicName(row.firstKnownFromBand),
    firstKnownFromCertainty: row.firstKnownFromCertainty,
    sources: contents.filter((item) => item.versionId === row.id).map((item) => item.source.title),
    variants: row.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      firstKnownFrom: publicName(variant.firstKnownFrom) ?? publicName(variant.firstKnownFromBand),
    })),
  }));
}

function buildSources(rows: SourceContentRow[]): PublicSourceContent[] {
  // One line per source: a source that carries two versions of the work is still one album.
  const seen = new Set<number>();
  return rows.flatMap((row) => {
    if (seen.has(row.source.id)) return [];
    seen.add(row.source.id);
    return [{ id: row.source.id, title: row.source.title, kind: row.source.sourceKind?.name ?? null, date: dateOf(row.source), place: row.place }];
  });
}

/** Outside links from verified IDs. A place page uses it too (HSA-253). */
export function buildLinks(rows: WorkLinkRow[]): PublicOuterLink[] {
  return rows.flatMap((row) => {
    const url = externalAddress(row.linkSystem.urlTemplate, row.value);
    // Only a secure web address becomes a link.
    return url.startsWith("https://")
      ? [{ label: row.linkSystem.name, url, identifies: row.linkSystem.purpose === "IDENTIFY", forReading: row.linkSystem.purpose === "READ" }]
      : [];
  });
}

/** A suite's official order (suite-part rows), and the works "part of" it at times (item 143). */
function buildSuite(work: PublicWorkRow, refs: PartOfRow[]): PublicSuite | null {
  const parts = work.suiteParts.map((part) => workLink(part.partWork));
  const listed = new Set(parts.map((part) => part.id));
  const alsoAtTimes = refs.flatMap((ref) => {
    const from = ref.from.work;
    if (ref.fromId === work.id || !from || listed.has(from.id)) return [];
    return [{ work: workLink(from), certainty: ref.certainty, date: dateOf(ref) }];
  });
  if (parts.length === 0 && alsoAtTimes.length === 0 && work.suiteStructure === null) return null;
  return { parts, alsoAtTimes };
}

/** The suites this work is part of: by a suite-part row, or by a "part of" reference. */
function buildPartOf(work: PublicWorkRow, refs: PartOfRow[]): PublicWorkLink[] {
  const out = new Map<number, PublicWorkLink>();
  for (const row of work.partOfSuites) out.set(row.suiteWork.id, workLink(row.suiteWork));
  for (const ref of refs) if (ref.fromId === work.id && ref.to.work) out.set(ref.to.work.id, workLink(ref.to.work));
  return [...out.values()];
}

/**
 * Everything the song page needs except the performances, by slug. Null when no public work has
 * the slug. A fixed number of queries (eight), whatever the number of credits, versions or sources.
 */
async function readPublicWorkPage(slug: string, db: PrismaClient): Promise<PublicWorkPage | null> {
  const work = await loadPublicWorkRow(db, slug);
  if (!work || work.slug === null) return null;
  const [names, versions, contents, refs, links, notes, aboutRows, mentionRows] = await Promise.all([
    getPublicWork(work.id, db),
    loadPublicVersions(db, work.id),
    loadSourceContents(db, work.id),
    loadPartOfReferences(db, work.id),
    loadWorkLinks(db, work.id),
    loadPublicNotes(db, [work.id]),
    loadWrittenAbout(db, work.id),
    loadMentions(db, work.id),
  ]);
  const writtenFor = publicName(work.writtenForBand) ?? publicName(work.writtenForPerson);
  return {
    id: work.id,
    slug: work.slug,
    title: work.title,
    alsoKnownAs: names?.alsoKnownAs ?? [],
    kind: work.workKind.name,
    workingTitle: work.titleStatus === "WORKING_TITLE",
    traditional: work.traditional,
    written: dateOf(work),
    writtenFor: writtenFor ? { name: writtenFor, certainty: work.writtenForCertainty } : null,
    credits: work.credits.map((credit) => ({
      id: credit.id,
      kind: credit.kind,
      role: credit.role.name,
      name: credit.person.name,
      certainty: credit.certainty,
      partOnly: credit.passageId !== null,
    })),
    singers: work.defaultSingers.map((singer) => ({ id: singer.id, name: publicName(singer.person) })),
    defaultDelivery: work.defaultDelivery,
    notes: notes.map((row) => row.note),
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    links: buildLinks(links),
    sources: buildSources(contents),
    versions: buildVersions(versions, work.displayVersionId, contents),
    suite: buildSuite(work, refs),
    partOf: buildPartOf(work, refs),
    pageText: work.entity.pageText,
    updatedAt: work.updatedAt,
  };
}

const workPageOnce = cache(readPublicWorkPage);

/** The song page, read once per request: `generateMetadata` and the page share the one read (HSA-301). */
export function getPublicWorkPage(slug: string, db: PrismaClient = getPrisma()): Promise<PublicWorkPage | null> {
  return workPageOnce(slug, db);
}

/** True when a public work has this slug, for the proxy's 404. */
export function publicWorkExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return workExists(slug, db);
}

/** The address and last change of every public work with a slug, for the sitemap. */
export async function listPublicWorkAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await db.work.findMany({ where: { ...visibleWhere("work"), slug: { not: null } }, orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}
