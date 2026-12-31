import type { PrismaClient } from "@/generated/prisma/client";
import { loadLineupFacts, type SongPerformance } from "@/lib/data/counting";
import { bandPlayedReader, lineupReader } from "@/lib/membership/lineup";
import type { LineupFact } from "@/lib/people/appearances";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { singersOfCountedSegments } from "./segment-singers";
import { ids, placeInSet, readSetPlaces, type SetPlace } from "./set-places";
import { defaultSingersOf } from "./singers";

/** Who made one performance of a song. */
export interface Performers {
  /** The people who sang it, a harmony, backing or part-only lead too. Empty for a quote. */
  singers: ReadonlySet<number>;
  /** The people in the lineup for it. */
  lineup: ReadonlySet<number>;
  /**
   * The band of its set, when that band is public; else the band of its show. Null when every
   * member but Hunter sat it out (`bandPlayedReader`).
   */
  bandId: number | null;
}

const NO_ONE: ReadonlySet<number> = new Set();

/**
 * Who sang each performed segment of a public work at a listed show, a studio session too (item
 * 222: a filter lists them; no count changes): the one singer rule, by the same path as `sangAt`.
 */
async function singersBySegment(db: PrismaClient, performances: readonly SongPerformance[], places: readonly SetPlace[], lineup: Promise<LineupFact[]>): Promise<Map<number, Set<number>>> {
  const [defaults, hunter] = await Promise.all([defaultSingersOf(db, null), db.person.findFirst({ where: { key: HUNTER_KEY }, select: { id: true } })]);
  const hits = await singersOfCountedSegments(db, {
    where: {},
    defaultSingersOf: (workId) => defaults.get(workId) ?? [],
    hunterId: hunter?.id ?? null,
    lineup,
    ownEntry: () => true,
    read: { segments: performances.flatMap(({ segmentId: id, workId, setId, delivery, quoted }) => (quoted ? [] : [{ id, workId, setId, delivery }])).sort((a, b) => a.id - b.id), places },
  });
  const out = new Map<number, Set<number>>();
  for (const hit of hits) out.set(hit.segmentId, (out.get(hit.segmentId) ?? new Set<number>()).add(hit.personId));
  return out;
}

/**
 * Who sang and who played each of these performances, for the song list's "Sung by" and "Played
 * with": song by song, not show by show (user, 2026-12-29). The lineup is the one lineup rule at
 * the segment (`inLineup`); a quote has the lineup of the segment that quotes it. A fixed number
 * of flat queries, whatever the number of performances, and none of their segments again.
 */
export async function performersOf(db: PrismaClient, performances: readonly SongPerformance[]): Promise<Map<SongPerformance, Performers>> {
  const lineup = loadLineupFacts(db, null);
  const placesRead = readSetPlaces(db, ids(performances.map((one) => one.setId)));
  // Every read joins one `Promise.all` at once: a read that fails while nothing waits for it would stop the public server.
  const [singers, places, entries] = await Promise.all([placesRead.then((found) => singersBySegment(db, performances, found, lineup)), placesRead, lineup]);
  const setOf = new Map(places.map((set) => [set.id, set]));
  const lineupAt = lineupReader(entries);
  const bandPlayed = bandPlayedReader(entries);
  const out = new Map<SongPerformance, Performers>();
  for (const one of performances) {
    const set = setOf.get(one.setId);
    if (!set) continue;
    const at = placeInSet(set, one.segmentId);
    out.set(one, { singers: (one.quoted ? undefined : singers.get(one.segmentId)) ?? NO_ONE, lineup: lineupAt(at), bandId: bandPlayed(at) ? set.bandId : null });
  }
  return out;
}
