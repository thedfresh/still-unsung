import type { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * The citations of a show and its parts (HSA-530): the admin show list's Sources column and its
 * "No source" filter. The parts are the records that hang from the show: its sets, segments, bill
 * and lineup entries and recordings, and a segment's portion, variants, renditions, appearances,
 * singers and lineup. Every citation counts, public or not: this is the curator's count.
 */

const CITED = { entity: { is: { citations: { some: {} } } } } as const;

/** A segment that has a citation, on itself or on one of its parts. */
const SEGMENT_CITED: Prisma.SegmentWhereInput = {
  OR: [
    CITED,
    { portion: { some: CITED } },
    { variants: { some: CITED } },
    { renditions: { some: CITED } },
    { appearances: { some: CITED } },
    { vocals: { some: CITED } },
    { lineup: { some: CITED } },
  ],
};

/** A show with a citation on itself or on any of its parts. */
export function showCitedWhere(): Prisma.ShowWhereInput {
  return {
    OR: [
      CITED,
      { sets: { some: { OR: [CITED, { lineup: { some: CITED } }, { segments: { some: SEGMENT_CITED } }] } } },
      { bill: { some: CITED } },
      { lineup: { some: CITED } },
      { recordings: { some: CITED } },
    ],
  };
}

/** The "No source" filter: a show with no citation on itself or on any of its parts. */
export function showNoSourceWhere(): Prisma.ShowWhereInput {
  return { NOT: showCitedWhere() };
}

/** The entity of a part of one of the shows `ids`, by each kind of part. */
function partOfShows(ids: number[]): Prisma.EntityWhereInput[] {
  const inShows = { showId: { in: ids } };
  const inSet = { set: { is: inShows } };
  const inSegment = { segment: { is: inSet } };
  return [
    { show: { is: { id: { in: ids } } } },
    { set: { is: inShows } },
    { segment: { is: inSet } },
    { billEntry: { is: inShows } },
    { recording: { is: inShows } },
    { lineupEntry: { is: { OR: [inShows, inSet, inSegment] } } },
    { portionEntry: { is: inSegment } },
    { segmentVariant: { is: inSegment } },
    { rendition: { is: inSegment } },
    { appearance: { is: inSegment } },
    { vocalEntry: { is: inSegment } },
  ];
}

const SHOW_OF_SET = { select: { showId: true } } as const;
const SHOW_OF_SEGMENT = { select: { set: SHOW_OF_SET } } as const;
const SEGMENT_PART = { select: { segment: SHOW_OF_SEGMENT } } as const;

/** The select that finds the show of a cited entity, whatever part it is. */
const OWNER_SELECT = {
  show: { select: { id: true } },
  set: SHOW_OF_SET,
  segment: SHOW_OF_SEGMENT,
  billEntry: { select: { showId: true } },
  recording: { select: { showId: true } },
  lineupEntry: { select: { showId: true, set: SHOW_OF_SET, segment: SHOW_OF_SEGMENT } },
  portionEntry: SEGMENT_PART,
  segmentVariant: SEGMENT_PART,
  rendition: SEGMENT_PART,
  appearance: SEGMENT_PART,
  vocalEntry: SEGMENT_PART,
} as const;

type Owner = Prisma.EntityGetPayload<{ select: typeof OWNER_SELECT }>;

/** The show that a cited entity belongs to. */
function ownerShow(entity: Owner): number | null {
  const viaSegment = entity.portionEntry ?? entity.segmentVariant ?? entity.rendition ?? entity.appearance ?? entity.vocalEntry;
  const lineup = entity.lineupEntry;
  return (
    entity.show?.id ??
    entity.set?.showId ??
    entity.segment?.set.showId ??
    entity.billEntry?.showId ??
    entity.recording?.showId ??
    lineup?.showId ??
    lineup?.set?.showId ??
    lineup?.segment?.set.showId ??
    viaSegment?.segment.set.showId ??
    null
  );
}

/**
 * The shows of one citation query. The query names each show 13 times (`partOfShows`), and the
 * database takes at most 32,767 values in one query: the whole Shows index (HSA-548) is read in batches.
 */
const SHOWS_PER_QUERY = 1000;

/** Each show's number of citations, on itself and on its parts. One query a thousand shows; a show with none is 0. */
export async function showCitationCounts(db: PrismaClient, showIds: readonly number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>(showIds.map((id) => [id, 0]));
  const batches: number[][] = [];
  for (let start = 0; start < showIds.length; start += SHOWS_PER_QUERY) batches.push(showIds.slice(start, start + SHOWS_PER_QUERY));
  const found = await Promise.all(
    batches.map((ids) =>
      db.citation.findMany({
        where: { entity: { is: { OR: partOfShows(ids) } } },
        select: { entity: { select: OWNER_SELECT } },
      }),
    ),
  );
  for (const row of found.flat()) {
    const show = ownerShow(row.entity);
    if (show !== null && out.has(show)) out.set(show, out.get(show)! + 1);
  }
  return out;
}
