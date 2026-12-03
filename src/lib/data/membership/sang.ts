import type { PrismaClient } from "@/generated/prisma/client";
import { countedPlayWhere, loadLineupFacts } from "@/lib/data/counting";
import { allOf, ENTITY_FLAG, isShown, visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { isHunterKey } from "@/lib/people/hunter";
import type { LineupFact } from "@/lib/people/appearances";
import { isSungDelivery, singersOf } from "@/lib/membership/singers";
import { defaultSingersOf } from "./singers";

export interface SangAtRow {
  workId: number;
  title: string;
  slug: string | null;
  /** The counted shows where the person sang the work. */
  shows: number;
  /** The parts sung, in lower case, in the order first met: "lead", "harmony", "backing". */
  roles: string[];
}

/**
 * Sang at: for each public work, the counted shows where the person sang a counted play of it,
 * once per show, by the one singer rule (`singersOf`): a vocal entry of the segment, else the work's
 * default singer when in the lineup, else Hunter. A fragment, talk or a private segment is not
 * singing the song. A segment that is not sung gives no derived singer.
 *
 * For anyone but Hunter the rule needs only the person's own lineup entries (`lineup`, which a
 * page that has them passes in; else one read) and one read of the segments: a work's other
 * default singers do not change whether this person is one. Hunter is the singer of every counted
 * sung play that has no vocal entry and no default singer in the lineup, so his list also reads
 * every default singer and every lineup entry.
 */
export async function sangAt(db: PrismaClient, person: { id: number; key: string }, lineup?: LineupFact[] | Promise<LineupFact[]>): Promise<SangAtRow[]> {
  const isHunter = isHunterKey(person.key);
  const [defaults, entries] = await Promise.all([
    isHunter ? defaultSingersOf(db, null) : null,
    isHunter ? loadLineupFacts(db, null) : (lineup ?? loadLineupFacts(db, person.id)),
  ]);
  const mine = { OR: [{ vocals: { some: { personId: person.id, ...visibleWithin("vocalEntry", "segment") } } }, { work: { defaultSingers: { some: { personId: person.id, ...visibleWhere("workSinger") } } } }] };
  const segments = await db.segment.findMany({
    where: allOf(countedPlayWhere(), { work: visibleWhere("work") }, isHunter ? {} : mine),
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
      vocals: { where: visibleWithin("vocalEntry", "segment"), orderBy: { id: "asc" }, select: { personId: true, role: true } },
    },
  });
  const byWork = new Map<number, { title: string; slug: string | null; shows: Set<number>; roles: Set<string> }>();
  for (const segment of segments) {
    const work = segment.work;
    if (!work) continue;
    const { set } = segment;
    const setBand = isShown(set.band) ? { bandId: set.band.id, isHunterBand: set.band.isHunterBand } : { bandId: set.show.bandId, isHunterBand: set.show.band?.isHunterBand ?? false };
    const singers = singersOf({
      vocals: segment.vocals,
      defaultSingers: defaults ? (defaults.get(work.id) ?? []) : [person.id],
      isSung: isSungDelivery(segment.delivery ?? work.defaultDelivery),
      hunterId: isHunter ? person.id : null,
      lineup: entries,
      at: { ...setBand, showId: set.showId, setId: set.id, segmentId: segment.id, date: set.show },
    });
    // The rule names the lead singers. The person's own harmony or backing entries are singing too.
    const own = segment.vocals.filter((vocal) => vocal.personId === person.id && vocal.role !== "LEAD");
    for (const singer of [...singers.people, ...own]) {
      if (singer.personId !== person.id) continue;
      const entry = byWork.get(work.id) ?? { title: work.title, slug: work.slug, shows: new Set<number>(), roles: new Set<string>() };
      entry.shows.add(set.showId);
      entry.roles.add(singer.role.toLowerCase());
      byWork.set(work.id, entry);
    }
  }
  return [...byWork].map(([workId, entry]) => ({ workId, title: entry.title, slug: entry.slug, shows: entry.shows.size, roles: [...entry.roles] }));
}
