import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PAGE_TEXT, PUBLIC_NOTE, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { JOIN, NAMED, SHOW_LINE } from "./selects";

/**
 * The queries behind the public show page. Each function is one query, and the page calls each
 * once, so the query count does not depend on the number of sets and segments. Every select is
 * explicit and lists only public fields (see `src/lib/data/visibility/filters.ts`).
 */
export function loadPublicShow(db: PrismaClient, slug: string) {
  return db.show.findFirst({
    ...JOIN,
    where: { slug, ...visibleWhere("show") },
    select: {
      // The date, the place name the show used and its place: the one select of a show line.
      ...SHOW_LINE,
      timeLabel: true,
      scheduledTime: true,
      scheduledTimeCertainty: true,
      billedAs: true,
      status: true,
      statusCertainty: true,
      hunterParticipationCertainty: true,
      showType: { select: { name: true } },
      updatedAt: true,
      ...PAGE_TEXT,
      band: { select: { id: true, name: true, slug: true, isHunterBand: true, ...ENTITY_FLAG } },
      eventName: true,
      bill: {
        where: visibleWhere("billEntry"),
        orderBy: { position: "asc" },
        select: { id: true, role: true, certainty: true, actBand: NAMED, actPerson: NAMED },
      },
      recordings: {
        where: visibleWhere("recording"),
        orderBy: { id: "asc" },
        select: {
          id: true,
          lengthMinutes: true,
          inCirculation: true,
          source: true,
          recordingType: { select: { name: true } },
          taper: NAMED,
        },
      },
    },
  });
}

export function loadPublicSets(db: PrismaClient, showId: number) {
  return db.set.findMany({
    ...JOIN,
    where: { showId, ...visibleWhere("set") },
    orderBy: { position: "asc" },
    select: { id: true, ...SET_LINE, incompleteReason: { select: { name: true } } },
  });
}

/** What a public set shows: its type and its band. The show page and the show cards share it. */
export const SET_LINE = {
  setType: { select: { name: true, displayName: true } },
  band: { select: { id: true, name: true, isHunterBand: true, ...ENTITY_FLAG } },
} as const;

/**
 * The shape of the segments of the public sets, private ones included but only as structure: the
 * order, the join mark and the flag. This lets a hidden segment break or keep a
 * segue chain, with no content read.
 */
export function loadSegmentStructure(db: PrismaClient, setIds: number[]) {
  return db.segment.findMany({
    where: { setId: { in: setIds } },
    // `sortKey` is stored with byte order, so the database order is the reading order.
    orderBy: [{ setId: "asc" }, { sortKey: "asc" }],
    select: { id: true, setId: true, joinsNext: true, ...ENTITY_FLAG },
  });
}

/** The columns of a segment's own row that the public pages read. */
const SEGMENT_OWN = {
  id: true,
  setId: true,
  delivery: true,
  extent: true,
  portionNote: true,
  summary: true,
  onShowPage: true,
  playedCertainty: true,
  cutAtStart: true,
  cutAtEnd: true,
  hasGaps: true,
  workCertainty: true,
  tuneFromCertainty: true,
  deliveredByCertainty: true,
} as const;

/** The work of a segment. The default singers are the ones who are people and public; the one singer rule reads them. */
const WORK_SELECT = {
  id: true,
  title: true,
  slug: true,
  defaultDelivery: true,
  defaultSingers: { where: { personId: { not: null }, ...visibleWhere("workSinger"), person: visibleWhere("person") }, orderBy: { id: "asc" }, select: { personId: true } },
  workKind: { select: { tickedByDefault: true } },
  ...ENTITY_FLAG,
} as const;

/** A vocal entry. The slug links the singer's name; the key only tells the builder who Hunter is and never leaves it. */
const VOCAL_SELECT = {
  id: true,
  role: true,
  personId: true,
  passageId: true,
  scopeNote: true,
  person: { select: { ...NAMED.select, slug: true, key: true } },
  passage: { select: { id: true, label: true, role: true, ...ENTITY_FLAG } },
} as const;

/** Who delivered a segment. The key only tells the builder who Hunter is and never leaves it. */
const DELIVERED_BY_SELECT = { ...NAMED.select, key: true } as const;

/** Which vocal entries both reads take, and their order: the public ones of a public segment. */
const PUBLIC_VOCALS = { where: visibleWithin("vocalEntry", "segment"), orderBy: { id: "asc" } } as const;

/** Which segments both reads take, and their order: the public segments of the sets (the segment's flag, its set's and its show's). */
export const publicSegmentsOf = (setIds: number[]) => ({ where: { setId: { in: setIds }, ...visibleWhere("segment") }, orderBy: { id: "asc" } }) as const;

/** The public segments of these sets, with their relations. One query, for a single show. */
export function loadPublicSegments(db: PrismaClient, setIds: number[]) {
  return db.segment.findMany({
    ...JOIN,
    ...publicSegmentsOf(setIds),
    select: {
      ...SEGMENT_OWN,
      work: { select: WORK_SELECT },
      tuneFromWork: { select: { title: true, ...ENTITY_FLAG } },
      deliveredBy: { select: DELIVERED_BY_SELECT },
      vocals: { ...PUBLIC_VOCALS, select: VOCAL_SELECT },
    },
  });
}

/**
 * The same rows as `loadPublicSegments`, for many shows (HSA-440). The join form runs a lateral
 * sub-query for each relation on every segment: about 0.4 s for the segments of every show. This
 * form reads the plain segments, then the works, the people and the vocal entries each in one
 * query by ID, and joins them in memory: 4 queries, about 20 ms for the same segments.
 */
export async function loadPublicSegmentsBatched(db: PrismaClient, setIds: number[]): Promise<PublicSegmentRow[]> {
  const segments = await db.segment.findMany({
    ...JOIN,
    ...publicSegmentsOf(setIds),
    select: { ...SEGMENT_OWN, workId: true, tuneFromWorkId: true, deliveredById: true },
  });
  const unique = (ids: (number | null)[]) => [...new Set(ids.filter((id): id is number => id !== null))];
  const workIds = unique(segments.flatMap((row) => [row.workId, row.tuneFromWorkId]));
  const singerIds = unique(segments.map((row) => row.deliveredById));
  const [works, people, vocals] = await Promise.all([
    workIds.length > 0 ? db.work.findMany({ where: { id: { in: workIds } }, select: WORK_SELECT }) : [],
    singerIds.length > 0 ? db.person.findMany({ where: { id: { in: singerIds } }, select: { id: true, ...DELIVERED_BY_SELECT } }) : [],
    segments.length > 0
      ? db.vocalEntry.findMany({ where: { segmentId: { in: segments.map((row) => row.id) }, ...PUBLIC_VOCALS.where }, orderBy: PUBLIC_VOCALS.orderBy, select: { segmentId: true, ...VOCAL_SELECT } })
      : [],
  ]);
  const workById = new Map(works.map((work) => [work.id, work]));
  const personById = new Map(people.map((person) => [person.id, person]));
  const vocalsOf = new Map<number, typeof vocals>();
  for (const vocal of vocals) vocalsOf.set(vocal.segmentId, [...(vocalsOf.get(vocal.segmentId) ?? []), vocal]);
  return segments.map(({ workId, tuneFromWorkId, deliveredById, ...own }) => {
    const tuneFrom = tuneFromWorkId === null ? undefined : workById.get(tuneFromWorkId);
    const singer = deliveredById === null ? undefined : personById.get(deliveredById);
    return {
      ...own,
      work: (workId === null ? undefined : workById.get(workId)) ?? null,
      tuneFromWork: tuneFrom ? { title: tuneFrom.title, entity: tuneFrom.entity } : null,
      deliveredBy: singer ? { name: singer.name, key: singer.key, entity: singer.entity } : null,
      vocals: vocalsOf.get(own.id) ?? [],
    };
  });
}

/** The public notes attached to any of the records. A private note is never selected. */
export function loadPublicNotes(db: PrismaClient, entityIds: number[]) {
  return db.noteAttachment.findMany({
    ...JOIN,
    where: { entityId: { in: entityIds }, note: PUBLIC_NOTE },
    orderBy: { id: "asc" },
    select: { entityId: true, note: { select: { id: true, body: true } } },
  });
}

/** The active outside IDs of the recordings, with the link system that can turn them into links. */
export function loadRecordingLinks(db: PrismaClient, recordingIds: number[]) {
  return db.externalId.findMany({
    ...JOIN,
    where: { entityId: { in: recordingIds }, isActive: true, linkSystem: { urlTemplate: { not: null } } },
    orderBy: { id: "asc" },
    select: { entityId: true, value: true, linkSystem: { select: { name: true, urlTemplate: true, purpose: true } } },
  });
}

export type PublicShowRow = NonNullable<Awaited<ReturnType<typeof loadPublicShow>>>;
export type PublicSetRow = Awaited<ReturnType<typeof loadPublicSets>>[number];
export type SegmentStructureRow = Awaited<ReturnType<typeof loadSegmentStructure>>[number];
export type PublicSegmentRow = Awaited<ReturnType<typeof loadPublicSegments>>[number];
export type PublicNoteRow = Awaited<ReturnType<typeof loadPublicNotes>>[number];
export type RecordingLinkRow = Awaited<ReturnType<typeof loadRecordingLinks>>[number];
