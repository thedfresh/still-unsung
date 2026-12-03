import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { JOIN, NAMED, publicSegments, SEGMENT_VARIANTS_WHERE } from "./selects";

/**
 * The queries behind the Sources view of the public show page (HSA-260). The other views do not
 * run them. Each function is one query, so the count does not depend on the number of segments.
 * Every select is explicit. A citation's `excerpt` is private and is never selected; its source,
 * recording and contributor come with their public flag, and the code drops the private ones.
 */
const FIRST_KNOWN = {
  firstKnownFrom: NAMED,
  firstKnownFromBand: NAMED,
  origin: NAMED,
  originCertainty: true,
} as const;

/** The citations on the records, with their public parts only. */
export function loadCitations(db: PrismaClient, entityIds: number[]) {
  return db.citation.findMany({
    ...JOIN,
    where: { entityId: { in: entityIds } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      entityId: true,
      aspect: true,
      place: true,
      citedOn: true,
      note: true,
      contributorId: true,
      contributor: NAMED,
      source: { select: { id: true, title: true, sourceKind: { select: { name: true } }, ...ENTITY_FLAG } },
      recording: { select: { id: true, recordingType: { select: { name: true } }, ...ENTITY_FLAG } },
    },
  });
}

/**
 * What the Sources view adds to the public segments: who transcribed the words, the parts a
 * fixed suite gives a segment that lists none, and where the variants and renditions were first
 * known from.
 */
export function loadSegmentSources(db: PrismaClient, ids: number[]) {
  return publicSegments(db, ids, {
      id: true,
      transcribedBy: NAMED,
      work: {
        select: {
          suiteStructure: true,
          ...ENTITY_FLAG,
          suiteParts: {
            where: visibleWhere("suitePart"),
            orderBy: { position: "asc" },
            select: { partWork: { select: { title: true, ...ENTITY_FLAG } } },
          },
        },
      },
      variants: {
        where: SEGMENT_VARIANTS_WHERE,
        orderBy: { id: "asc" },
        select: { variant: { select: { id: true, name: true, ...FIRST_KNOWN } } },
      },
      renditions: {
        where: visibleWithin("rendition", "segment"),
        orderBy: { id: "asc" },
        select: {
          id: true,
          description: true,
          passage: { select: { label: true, role: true, ...ENTITY_FLAG } },
          ...FIRST_KNOWN,
        },
      },
  });
}

export type CitationRow = Awaited<ReturnType<typeof loadCitations>>[number];
export type SegmentSourcesRow = Awaited<ReturnType<typeof loadSegmentSources>>[number];
