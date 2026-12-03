import type { PrismaClient } from "@/generated/prisma/client";
import { countedPlayWhere, loadLineupFacts } from "@/lib/data/counting";
import { allOf, ENTITY_FLAG, isShown, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { isSungDelivery, singersOf } from "@/lib/membership/singers";
import { defaultSingersOf } from "./singers";

/**
 * Who sang each work, for the song list's "who sang it" filter (architecture P7). It runs the one
 * singer rule (`singersOf`) over every counted segment of a public work, the same rule and the same
 * whole-archive path as `sangAt`, so the filter and a person's "sang" list give one answer. A
 * person's own harmony or backing entry counts as singing too. Four queries, whatever the number of
 * works.
 */
export async function singersByWork(db: PrismaClient): Promise<Map<number, Set<number>>> {
  const [defaults, entries, hunter] = await Promise.all([
    defaultSingersOf(db, null),
    loadLineupFacts(db, null),
    db.person.findFirst({ where: { key: HUNTER_KEY }, select: { id: true } }),
  ]);
  const segments = await db.segment.findMany({
    where: allOf(countedPlayWhere(), { work: visibleWhere("work") }),
    orderBy: { id: "asc" },
    select: {
      id: true,
      delivery: true,
      work: { select: { id: true, defaultDelivery: true } },
      set: {
        select: {
          id: true,
          showId: true,
          band: { select: { id: true, isHunterBand: true, ...ENTITY_FLAG } },
          show: { select: { bandId: true, dateYear: true, dateMonth: true, dateDay: true, band: { select: { isHunterBand: true } } } },
        },
      },
      vocals: { where: visibleWithin("vocalEntry", "segment"), orderBy: { id: "asc" }, select: { personId: true, role: true } },
    },
  });
  const out = new Map<number, Set<number>>();
  for (const segment of segments) {
    const work = segment.work;
    if (!work) continue;
    const { set } = segment;
    const setBand = isShown(set.band) ? { bandId: set.band.id, isHunterBand: set.band.isHunterBand } : { bandId: set.show.bandId, isHunterBand: set.show.band?.isHunterBand ?? false };
    const singers = singersOf({
      vocals: segment.vocals,
      defaultSingers: defaults.get(work.id) ?? [],
      isSung: isSungDelivery(segment.delivery ?? work.defaultDelivery),
      hunterId: hunter?.id ?? null,
      lineup: entries,
      at: { ...setBand, showId: set.showId, setId: set.id, segmentId: segment.id, date: set.show },
    });
    const own = segment.vocals.filter((vocal) => vocal.role !== "LEAD");
    for (const singer of [...singers.people, ...own]) {
      if (singer.personId === null) continue;
      out.set(work.id, (out.get(work.id) ?? new Set<number>()).add(singer.personId));
    }
  }
  return out;
}
