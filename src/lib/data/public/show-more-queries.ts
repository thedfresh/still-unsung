import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PUBLIC_ENTITY } from "./visibility";

/**
 * The second group of queries behind the public show page: the lineup, the kinds of evidence,
 * and what points at the show. Each function is one query. Every select is explicit and lists
 * only public fields: a citation gives its kinds only, never its excerpt, note or place.
 */
const JOIN = { relationLoadStrategy: "join" } as const;

const NAMED = { select: { name: true, ...ENTITY_FLAG } } as const;
const PERSON_LINE = { select: { name: true, slug: true, ...ENTITY_FLAG } } as const;

/** Where the lineup entries of a show can sit: the band (its members), the show, its sets and segments. */
export interface LineupScope {
  bandId: number | null;
  showId: number;
  setIds: number[];
  segmentIds: number[];
}

/** The public lineup entries of the band, the show, its sets and its public segments, with public people only. */
export function loadLineup(db: PrismaClient, scope: LineupScope) {
  return db.lineupEntry.findMany({
    ...JOIN,
    where: {
      ...PUBLIC_ENTITY,
      person: PUBLIC_ENTITY,
      OR: [
        ...(scope.bandId === null ? [] : [{ bandId: scope.bandId }]),
        { showId: scope.showId },
        { setId: { in: scope.setIds } },
        { segmentId: { in: scope.segmentIds } },
      ],
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      bandId: true,
      showId: true,
      setId: true,
      segmentId: true,
      personId: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      certainty: true,
      absent: true,
      memberOverride: true,
      person: PERSON_LINE,
      instruments: { orderBy: { id: "asc" }, select: { instrument: { select: { displayName: true } } } },
    },
  });
}

/** The kinds of evidence behind the records: source kind, recording type, a contributor or not. */
export function loadCitationKinds(db: PrismaClient, entityIds: number[]) {
  return db.citation.findMany({
    ...JOIN,
    where: { entityId: { in: entityIds } },
    orderBy: { id: "asc" },
    select: {
      contributorId: true,
      source: { select: { sourceKind: { select: { name: true } }, ...ENTITY_FLAG } },
      recording: { select: { recordingType: { select: { name: true } }, ...ENTITY_FLAG } },
    },
  });
}

/** The public references from public sources to the show ("main subject", "mentions" and the like). */
export function loadWrittenAbout(db: PrismaClient, showId: number) {
  return db.reference.findMany({
    ...JOIN,
    where: { toId: showId, ...PUBLIC_ENTITY, from: { isPublic: true, source: { isNot: null } } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      certainty: true,
      referenceKind: { select: { name: true } },
      from: { select: { source: { select: { id: true, title: true } } } },
    },
  });
}

const SHOW_LABEL = {
  slug: true,
  dateYear: true,
  dateMonth: true,
  dateDay: true,
  dateEndYear: true,
  dateEndMonth: true,
  dateEndDay: true,
  dateAsWritten: true,
  dateCertainty: true,
  placeName: NAMED,
} as const;

/** The public texts that link to the show: public guide pages, and public notes on other public shows. */
export function loadMentions(db: PrismaClient, showId: number) {
  return db.backlink.findMany({
    ...JOIN,
    where: {
      toEntityId: showId,
      OR: [{ fromNote: { isPublic: true } }, { fromGuidePage: PUBLIC_ENTITY }],
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      fromGuidePage: { select: { id: true, title: true, ...ENTITY_FLAG } },
      fromNote: {
        select: {
          isPublic: true,
          attachments: {
            where: { entityId: { not: showId }, entity: { isPublic: true, kind: "SHOW" } },
            orderBy: { id: "asc" },
            select: { entity: { select: { show: { select: SHOW_LABEL } } } },
          },
        },
      },
    },
  });
}

/** The address and last change of every public show with a slug, for the sitemap. */
export function loadPublicShowAddresses(db: PrismaClient) {
  return db.show.findMany({
    where: { ...PUBLIC_ENTITY, slug: { not: null } },
    orderBy: { id: "asc" },
    select: { slug: true, updatedAt: true },
  });
}

export type LineupRow = Awaited<ReturnType<typeof loadLineup>>[number];
export type CitationKindRow = Awaited<ReturnType<typeof loadCitationKinds>>[number];
export type WrittenAboutRow = Awaited<ReturnType<typeof loadWrittenAbout>>[number];
export type MentionRow = Awaited<ReturnType<typeof loadMentions>>[number];
