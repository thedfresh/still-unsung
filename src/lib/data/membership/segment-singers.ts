import type { PrismaClient } from "@/generated/prisma/client";
import { countedPlayWhere } from "@/lib/data/counting";
import { allOf, ENTITY_FLAG, isShown, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import type { LineupFact } from "@/lib/people/appearances";
import { isSungDelivery, partSingers, singersOf } from "@/lib/membership/singers";
import { partWordsOfVocal } from "./part-words";

export interface SegmentSinger {
  work: { id: number; title: string; slug: string | null };
  showId: number;
  personId: number;
  /** The part sung, in lower case: "lead", "harmony", "backing". */
  role: string;
}

interface WalkOptions {
  /** Extra condition on the segments read, for a caller that needs only some of them. */
  where: object;
  /** The default singers of a work, by the work's id. */
  defaultSingersOf: (workId: number) => number[];
  hunterId: number | null;
  lineup: LineupFact[];
  /** Which vocal entries count as singing besides the lead singers the rule names. */
  ownEntry: (vocal: { personId: number | null; role: string }) => boolean;
}

/**
 * The shared walk of the membership rule: every counted segment of a public work, mapped to its
 * singers by `singersOf` (a lead entry of the whole row, else the default singer when in the lineup,
 * else Hunter; only for sung segments). A person's own harmony, backing or part-only lead entry
 * counts as singing too, beside the song's singer, never in its place. A part-only lead is marked
 * as a part ("lead on the bridge"). One read of the segments, whatever the caller. `sangAt` and the
 * song list's "who sang it" map both use it, so they give one answer.
 */
export async function singersOfCountedSegments(db: PrismaClient, options: WalkOptions): Promise<SegmentSinger[]> {
  const segments = await db.segment.findMany({
    where: allOf(countedPlayWhere(), { work: visibleWhere("work") }, options.where),
    orderBy: { id: "asc" },
    select: {
      id: true,
      delivery: true,
      work: { select: { id: true, title: true, slug: true, defaultDelivery: true } },
      // The set's band when it has its own (a public one), else the show's.
      set: {
        select: {
          id: true,
          showId: true,
          band: { select: { id: true, isHunterBand: true, ...ENTITY_FLAG } },
          show: { select: { bandId: true, dateYear: true, dateMonth: true, dateDay: true, band: { select: { isHunterBand: true } } } },
        },
      },
      vocals: { where: visibleWithin("vocalEntry", "segment"), orderBy: { id: "asc" }, select: { personId: true, role: true, passageId: true, scopeNote: true, passage: { select: { id: true, label: true, role: true, ...ENTITY_FLAG } } } },
    },
  });
  const out: SegmentSinger[] = [];
  for (const segment of segments) {
    const work = segment.work;
    if (!work) continue;
    const { set } = segment;
    const setBand = isShown(set.band) ? { bandId: set.band.id, isHunterBand: set.band.isHunterBand } : { bandId: set.show.bandId, isHunterBand: set.show.band?.isHunterBand ?? false };
    const singers = singersOf({
      vocals: segment.vocals,
      defaultSingers: options.defaultSingersOf(work.id),
      isSung: isSungDelivery(segment.delivery ?? work.defaultDelivery),
      hunterId: options.hunterId,
      lineup: options.lineup,
      at: { ...setBand, showId: set.showId, setId: set.id, segmentId: segment.id, date: set.show },
    });
    // Harmony, backing and a lead of one part: the person sang, beside the song's singer.
    const own = partSingers(segment.vocals)
      .filter((vocal) => options.ownEntry(vocal))
      .map((vocal) => ({
        personId: vocal.personId,
        // A part-only entry reads as a part ("lead on the bridge"), so it does not read as a lead of the song.
        role: partWordsOfVocal(vocal) ?? vocal.role.toLowerCase(),
      }));
    for (const singer of [...singers.people.map((p) => ({ personId: p.personId, role: p.role.toLowerCase() })), ...own]) {
      if (singer.personId === null) continue;
      out.push({ work: { id: work.id, title: work.title, slug: work.slug }, showId: set.showId, personId: singer.personId, role: singer.role });
    }
  }
  return out;
}
