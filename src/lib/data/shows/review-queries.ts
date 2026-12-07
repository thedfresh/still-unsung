import type { PrismaClient } from "@/generated/prisma/client";
import { PANEL_ENTITY_SELECT } from "@/lib/data/visibility/filters";

/**
 * The queries behind the show review page. Each `load…` function is one database query, and the
 * page calls each once, so the query count does not depend on the number of segments. The join
 * load keeps each read with its relations in one query.
 */
export const JOIN = { relationLoadStrategy: "join" } as const;

const NAME = { select: { name: true } } as const;
const TITLE = { select: { title: true } } as const;
export const DATE_SELECT = { dateYear: true, dateMonth: true, dateDay: true, dateAsWritten: true } as const;

const FIRST_PLACE_NAME = { names: { orderBy: { position: "asc" }, take: 1, select: { name: true } } } as const;
/** The latest name of a place (highest position): the name a show takes when it carries none (item 81). */
export const LATEST_PLACE_NAME = { names: { orderBy: { position: "desc" }, take: 1, select: { name: true } } } as const;
/** What `adminShowName` of the labels module reads from a show. */
export const ADMIN_SHOW_NAME_SELECT = { ...DATE_SELECT, placeNameId: true, placeName: NAME, place: { select: LATEST_PLACE_NAME } } as const;

const PERSON_WITH_INSTRUMENTS = {
  person: NAME,
  instruments: { include: { instrument: { select: { name: true } } } },
} as const;

export function loadShow(db: PrismaClient, id: number) {
  return db.show.findUnique({
    ...JOIN,
    where: { id },
    include: {
      place: { include: LATEST_PLACE_NAME },
      placeName: NAME,
      band: NAME,
      showType: NAME,
      bill: { orderBy: { position: "asc" }, include: { actBand: NAME, actPerson: NAME } },
      lineup: { orderBy: { id: "asc" }, include: PERSON_WITH_INSTRUMENTS },
      recordings: { orderBy: { id: "asc" }, include: { recordingType: NAME, taper: NAME } },
    },
  });
}

export function loadSets(db: PrismaClient, showId: number) {
  return db.set.findMany({
    ...JOIN,
    where: { showId },
    orderBy: { position: "asc" },
    include: {
      setType: { select: { name: true, displayName: true } },
      incompleteReason: NAME,
      band: NAME,
      lineup: { orderBy: { id: "asc" }, include: PERSON_WITH_INSTRUMENTS },
    },
  });
}

export function loadSegments(db: PrismaClient, setIds: number[]) {
  return db.segment.findMany({
    ...JOIN,
    where: { setId: { in: setIds } },
    // `sortKey` is stored with byte order, so the database order is the reading order.
    orderBy: [{ setId: "asc" }, { sortKey: "asc" }],
    include: {
      work: TITLE,
      wordsFromWork: TITLE,
      tuneFromWork: TITLE,
      deliveredBy: NAME,
      vocals: { orderBy: { id: "asc" }, include: { person: NAME, passage: { select: { label: true } } } },
      lineup: { orderBy: { id: "asc" }, include: PERSON_WITH_INSTRUMENTS },
    },
  });
}

/** The show an entry belongs to, for its owner's words: its date and its band. */
const OWNER_SHOW = { select: { ...DATE_SELECT, band: NAME } } as const;
const OWNER_SET = { select: { position: true, showId: true, show: OWNER_SHOW } } as const;

/** A row of a segment with no name of its own: its segment, which reads with its set's show. */
const SEGMENT_ROW = { select: { segmentId: true, segment: { select: { summary: true, work: TITLE, set: { select: { showId: true, show: { select: DATE_SELECT } } } } } } } as const;

/** What `describeTarget` (review-map.ts) reads of any record to name it. */
/** The fields that name a record by itself; a mention adds the record it is on. */
export const NAMING_SELECT = {
  id: true,
  kind: true,
  show: { select: { ...DATE_SELECT, placeNameId: true, placeName: NAME, place: { include: LATEST_PLACE_NAME } } },
  set: { select: { position: true, showId: true, show: { select: DATE_SELECT } } },
  segment: {
    select: { summary: true, work: TITLE, set: { select: { showId: true, show: { select: DATE_SELECT } } } },
  },
  work: TITLE,
  person: NAME,
  band: NAME,
  place: { include: FIRST_PLACE_NAME },
  placeName: { select: { name: true, placeId: true } },
  period: { select: { name: true, bandId: true } },
  // A version, variant or passage links to its work's lyric page: it reads the work's ID.
  variant: { select: { name: true, version: { select: { workId: true } } } },
  passage: { select: { label: true, workId: true } },
  source: TITLE,
  recording: { select: { recordingType: NAME, showId: true, show: { select: DATE_SELECT } } },
  subject: NAME,
  guidePage: { select: { title: true, slug: true } },
  version: { select: { name: true, workId: true } },
  // A lineup or vocal entry has no name of its own: it reads through its owner (HSA-393).
  lineupEntry: { select: { showId: true, bandId: true, person: NAME, band: NAME, show: OWNER_SHOW, set: OWNER_SET, segment: { select: { summary: true, work: TITLE, set: OWNER_SET } } } },
  vocalEntry: { select: { person: NAME, segment: { select: { summary: true, work: TITLE, set: OWNER_SET } } } },
  // A row with no name of its own reads through its owner, with a link to it (HSA-402): its work, its row in a show, its show.
  credit: { select: { workId: true, work: TITLE, version: { select: { name: true, workId: true } }, passage: { select: { label: true, workId: true } } } },
  workSinger: { select: { workId: true, work: TITLE } },
  suitePart: { select: { suiteWorkId: true, suiteWork: TITLE } },
  sourceWork: { select: { workId: true, work: TITLE, source: TITLE } },
  versionBasis: { select: { version: { select: { name: true, workId: true } } } },
  versionPassage: { select: { version: { select: { name: true, workId: true } } } },
  variantPassage: { select: { variant: { select: { name: true, version: { select: { workId: true } } } } } },
  portionEntry: SEGMENT_ROW,
  segmentVariant: SEGMENT_ROW,
  rendition: SEGMENT_ROW,
  appearance: SEGMENT_ROW,
  billEntry: { select: { showId: true, show: { select: { ...DATE_SELECT, placeNameId: true, placeName: NAME, place: { include: LATEST_PLACE_NAME } } } } },
} as const;

/** What `describeTarget` (review-map.ts) reads of any record to name it. The hot paths use this narrow select; a mention then reads "Reference #id". */
export const TARGET_SELECT = NAMING_SELECT;

/**
 * `TARGET_SELECT` plus the record a mention is on, for the places that name a blocker (HSA-402). The
 * schema allows a mention on a mention ("any record to any record"), so it reads two levels: a
 * mention on a mention on a record. Deeper chains fall back to "Reference #id". Do not use it on a
 * hot path: it doubles the joins.
 */
export const MENTION_TARGET_SELECT = {
  ...NAMING_SELECT,
  reference: {
    select: {
      from: {
        select: { ...NAMING_SELECT, reference: { select: { from: { select: NAMING_SELECT } } } },
      },
    },
  },
} as const;

export function loadReferences(db: PrismaClient, fromIds: number[]) {
  return db.reference.findMany({
    ...JOIN,
    where: { fromId: { in: fromIds } },
    orderBy: { id: "asc" },
    // The mention's own page text and public mark (HSA-358), for the record panel's footer.
    include: { referenceKind: NAME, saidBy: NAME, to: { select: TARGET_SELECT }, entity: { select: PANEL_ENTITY_SELECT } },
  });
}

export function loadCitations(db: PrismaClient, entityIds: number[]) {
  return db.citation.findMany({
    ...JOIN,
    where: { entityId: { in: entityIds } },
    orderBy: { id: "asc" },
    include: {
      source: TITLE,
      contributor: NAME,
      recording: { select: { recordingType: NAME, showId: true, show: { select: DATE_SELECT } } },
    },
  });
}

export function loadNotes(db: PrismaClient, entityIds: number[]) {
  return db.noteAttachment.findMany({
    ...JOIN,
    where: { entityId: { in: entityIds } },
    orderBy: { id: "asc" },
    include: { note: true },
  });
}

export type ShowRow = NonNullable<Awaited<ReturnType<typeof loadShow>>>;
export type SetRow = Awaited<ReturnType<typeof loadSets>>[number];
export type SegmentRow = Awaited<ReturnType<typeof loadSegments>>[number];
export type ReferenceRow = Awaited<ReturnType<typeof loadReferences>>[number];
export type CitationRow = Awaited<ReturnType<typeof loadCitations>>[number];
export type NoteRow = Awaited<ReturnType<typeof loadNotes>>[number];
