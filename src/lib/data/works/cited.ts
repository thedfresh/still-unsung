import type { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * The citations of a work and its parts (HSA-531): the admin song list's Sources column. The parts
 * are the records that hang from the work: its passages, versions, credits, default singers and
 * suite parts, and a version's bases, passages, variants and variant passages. A performance is a
 * part of its show, not of the work: its citations count for the show (`shows/cited.ts`). Every
 * citation counts, public or not: this is the curator's count.
 */

/** The entity of a part of one of the works `ids`, by each kind of part. */
function partOfWorks(ids: number[]): Prisma.EntityWhereInput[] {
  const inWorks = { workId: { in: ids } };
  const inVersion = { version: { is: inWorks } };
  return [
    { work: { is: { id: { in: ids } } } },
    { passage: { is: inWorks } },
    { version: { is: inWorks } },
    { workSinger: { is: inWorks } },
    { suitePart: { is: { suiteWorkId: { in: ids } } } },
    { credit: { is: { OR: [inWorks, inVersion, { passage: { is: inWorks } }] } } },
    { versionBasis: { is: inVersion } },
    { versionPassage: { is: inVersion } },
    { variant: { is: inVersion } },
    { variantPassage: { is: { variant: { is: inVersion } } } },
  ];
}

const WORK_OF_VERSION = { select: { version: { select: { workId: true } } } } as const;

/** The select that finds the work of a cited entity, whatever part it is. */
const OWNER_SELECT = {
  work: { select: { id: true } },
  passage: { select: { workId: true } },
  version: { select: { workId: true } },
  workSinger: { select: { workId: true } },
  suitePart: { select: { suiteWorkId: true } },
  credit: { select: { workId: true, version: { select: { workId: true } }, passage: { select: { workId: true } } } },
  versionBasis: WORK_OF_VERSION,
  versionPassage: WORK_OF_VERSION,
  variant: WORK_OF_VERSION,
  variantPassage: { select: { variant: WORK_OF_VERSION } },
} as const;

type Owner = Prisma.EntityGetPayload<{ select: typeof OWNER_SELECT }>;

/** The work that a cited entity belongs to. */
function ownerWork(entity: Owner): number | null {
  const viaVersion = entity.versionBasis ?? entity.versionPassage ?? entity.variant ?? entity.variantPassage?.variant ?? null;
  const credit = entity.credit;
  return (
    entity.work?.id ??
    entity.passage?.workId ??
    entity.version?.workId ??
    entity.workSinger?.workId ??
    entity.suitePart?.suiteWorkId ??
    credit?.workId ??
    credit?.version?.workId ??
    credit?.passage?.workId ??
    viaVersion?.version.workId ??
    null
  );
}

/** Each work's number of citations, on itself and on its parts. One query; a work with none is 0. */
export async function workCitationCounts(db: PrismaClient, workIds: readonly number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>(workIds.map((id) => [id, 0]));
  if (workIds.length === 0) return out;
  const rows = await db.citation.findMany({
    where: { entity: { is: { OR: partOfWorks([...workIds]) } } },
    select: { entity: { select: OWNER_SELECT } },
  });
  for (const row of rows) {
    const work = ownerWork(row.entity);
    if (work !== null && out.has(work)) out.set(work, out.get(work)! + 1);
  }
  return out;
}
