import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PUBLIC_ENTITY } from "./visibility";

/**
 * The queries behind the Details view of the public show page (HSA-259). The Show view does not
 * run them. Each function is one query, so the count does not depend on the number of segments.
 * Every select is explicit and lists only public fields. Three columns are private unless a flag
 * allows them, and the flag is in the `where`, so a row without it is never read:
 *
 * - the words as heard and a rendition's words: only when the segment's `wordsPublic` is true;
 * - a version's wording: only when the version's `wordingPublic` is true (item 88).
 */
const JOIN = { relationLoadStrategy: "join" } as const;

const NAMED = { select: { name: true, ...ENTITY_FLAG } } as const;

const PASSAGE = { select: { id: true, label: true, role: true, ...ENTITY_FLAG } } as const;

const VERSION = { select: { id: true, name: true, displayName: true, ...ENTITY_FLAG } } as const;

/** The version, variants, passages, changes, motifs and singers of the public segments. */
export function loadSegmentDetails(db: PrismaClient, ids: number[]) {
  return db.segment.findMany({
    ...JOIN,
    where: { id: { in: ids }, ...PUBLIC_ENTITY },
    orderBy: { id: "asc" },
    select: {
      id: true,
      wordsVersion: VERSION,
      tuneVersion: VERSION,
      // Only the ID of the usual version: it is compared, never shown.
      work: { select: { displayVersionId: true } },
      portion: { where: PUBLIC_ENTITY, orderBy: { position: "asc" }, select: { id: true, passage: PASSAGE } },
      variants: {
        where: { ...PUBLIC_ENTITY, variant: PUBLIC_ENTITY },
        orderBy: { id: "asc" },
        select: { variant: { select: { id: true, name: true, description: true } } },
      },
      renditions: {
        where: PUBLIC_ENTITY,
        orderBy: { id: "asc" },
        select: { id: true, portionEntryId: true, change: true, description: true, passage: PASSAGE },
      },
      appearances: {
        where: { ...PUBLIC_ENTITY, passage: PUBLIC_ENTITY },
        orderBy: { id: "asc" },
        select: { id: true, passage: { select: { label: true } } },
      },
      vocals: {
        where: PUBLIC_ENTITY,
        orderBy: { id: "asc" },
        select: { id: true, role: true, scopeNote: true, person: NAMED, passage: PASSAGE },
      },
    },
  });
}

/**
 * The words as heard and the rendition words of the segments whose words are public. The flag is
 * in the `where`: a segment without it is not read at all.
 */
export function loadPublicWords(db: PrismaClient, ids: number[]) {
  return db.segment.findMany({
    ...JOIN,
    where: { id: { in: ids }, wordsPublic: true, ...PUBLIC_ENTITY },
    orderBy: { id: "asc" },
    select: {
      id: true,
      wordsAsHeard: true,
      renditions: { where: PUBLIC_ENTITY, orderBy: { id: "asc" }, select: { id: true, wording: true } },
    },
  });
}

/** The words as heard of the given segments, only where the segment's words are public. The Show view reads talk this way. */
export function loadTalkWords(db: PrismaClient, ids: number[]) {
  return db.segment.findMany({
    where: { id: { in: ids }, wordsPublic: true, ...PUBLIC_ENTITY },
    orderBy: { id: "asc" },
    select: { id: true, wordsAsHeard: true },
  });
}

/** The wording of passages in versions whose wording is marked shown (item 88). Others are never read. */
export function loadShownWording(db: PrismaClient, versionIds: number[], passageIds: number[]) {
  return db.versionPassage.findMany({
    ...JOIN,
    where: {
      versionId: { in: versionIds },
      passageId: { in: passageIds },
      ...PUBLIC_ENTITY,
      version: { wordingPublic: true, ...PUBLIC_ENTITY },
    },
    orderBy: [{ versionId: "asc" }, { position: "asc" }],
    select: { versionId: true, passageId: true, wording: true },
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

/** What the public segments name: public references to public records, with the record's name. */
export function loadSegmentReferences(db: PrismaClient, ids: number[]) {
  return db.reference.findMany({
    ...JOIN,
    where: { fromId: { in: ids }, ...PUBLIC_ENTITY, to: { isPublic: true } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      fromId: true,
      certainty: true,
      note: true,
      referenceKind: { select: { name: true, ruleKey: true } },
      to: {
        select: {
          kind: true,
          person: { select: { name: true } },
          band: { select: { name: true } },
          work: { select: { title: true } },
          subject: { select: { name: true, subjectKind: { select: { name: true } } } },
          source: { select: { title: true } },
          place: {
            select: { names: { where: PUBLIC_ENTITY, orderBy: { position: "desc" }, take: 1, select: { name: true } } },
          },
          placeName: { select: { name: true } },
          show: { select: SHOW_LABEL },
        },
      },
    },
  });
}

export type SegmentDetailRow = Awaited<ReturnType<typeof loadSegmentDetails>>[number];
export type PublicWordsRow = Awaited<ReturnType<typeof loadPublicWords>>[number];
export type ShownWordingRow = Awaited<ReturnType<typeof loadShownWording>>[number];
export type SegmentReferenceRow = Awaited<ReturnType<typeof loadSegmentReferences>>[number];
