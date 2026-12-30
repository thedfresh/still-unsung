import type { PrismaClient } from "@/generated/prisma/client";
import { loadLineupFacts } from "@/lib/data/counting";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { defaultSingersOf } from "./singers";
import { singersOfCountedSegments } from "./segment-singers";

/**
 * Who sang each work, and at which shows, for the song list's "who sang it" filter: by work, then
 * by person, the show IDs. It finds songs, never a count (`sangAt` counts). It runs the one
 * singer rule (`singersOf`) over every performed segment of a public work at a listed show, a
 * studio session or an interview too (item 222: a filter lists them; no count changes), by the
 * same path as `sangAt`. A
 * person's own harmony or backing entry counts as singing too. Four queries, whatever the number of
 * works.
 */
export async function singersByWork(db: PrismaClient): Promise<Map<number, Map<number, Set<number>>>> {
  const [defaults, entries, hunter] = await Promise.all([
    defaultSingersOf(db, null),
    loadLineupFacts(db, null),
    db.person.findFirst({ where: { key: HUNTER_KEY }, select: { id: true } }),
  ]);
  const hits = await singersOfCountedSegments(db, {
    where: {},
    defaultSingersOf: (workId) => defaults.get(workId) ?? [],
    hunterId: hunter?.id ?? null,
    lineup: entries,
    ownEntry: () => true,
    performed: true,
  });
  const out = new Map<number, Map<number, Set<number>>>();
  for (const hit of hits) {
    const ofWork = out.get(hit.work.id) ?? new Map<number, Set<number>>();
    ofWork.set(hit.personId, (ofWork.get(hit.personId) ?? new Set<number>()).add(hit.showId));
    out.set(hit.work.id, ofWork);
  }
  return out;
}
