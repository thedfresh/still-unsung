import type { PrismaClient } from "@/generated/prisma/client";
import { loadLineupFacts } from "@/lib/data/counting";
import { visibleWhere, visibleWithin } from "@/lib/data/visibility";
import { isHunterKey } from "@/lib/people/hunter";
import { compareNames } from "@/lib/order/names";
import type { LineupFact } from "@/lib/people/appearances";
import { defaultSingersOf } from "./singers";
import { singersOfCountedSegments } from "./segment-singers";

export interface SangAtRow {
  workId: number;
  title: string;
  slug: string | null;
  /** The counted shows where the person sang the work. */
  shows: number;
  /** The IDs of those shows, so a page can put each song on its show's row with no second read. */
  showIds: number[];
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
  const hits = await singersOfCountedSegments(db, {
    where: isHunter ? {} : mine,
    defaultSingersOf: (workId) => (defaults ? (defaults.get(workId) ?? []) : [person.id]),
    hunterId: isHunter ? person.id : null,
    lineup: entries,
    ownEntry: (vocal) => vocal.personId === person.id,
  });
  const byWork = new Map<number, { title: string; slug: string | null; shows: Set<number>; roles: Set<string> }>();
  for (const hit of hits) {
    if (hit.personId !== person.id) continue;
    const entry = byWork.get(hit.work.id) ?? { title: hit.work.title, slug: hit.work.slug, shows: new Set<number>(), roles: new Set<string>() };
    entry.shows.add(hit.showId);
    entry.roles.add(hit.role);
    byWork.set(hit.work.id, entry);
  }
  return [...byWork].map(([workId, entry]) => ({ workId, title: entry.title, slug: entry.slug, shows: entry.shows.size, showIds: [...entry.shows], roles: [...entry.roles] }));
}

/** A song a person sang at one show: its title and its address. */
export interface SungSong {
  workId: number;
  title: string;
  slug: string | null;
}

/**
 * The songs a person sang at each show, from the rows of `sangAt` (no read of its own), by title.
 * The person page's appearances table puts them on the show's row (HSA-388).
 */
export function songsSungByShow(rows: readonly SangAtRow[]): Map<number, SungSong[]> {
  const out = new Map<number, SungSong[]>();
  for (const row of rows) {
    for (const showId of row.showIds) out.set(showId, [...(out.get(showId) ?? []), { workId: row.workId, title: row.title, slug: row.slug }]);
  }
  for (const songs of out.values()) songs.sort((a, b) => compareNames(a.title, b.title) || a.workId - b.workId);
  return out;
}
