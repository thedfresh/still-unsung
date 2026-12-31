import type { Delivery, PrismaClient } from "@/generated/prisma/client";
import { showIndex } from "@/lib/data/order";
import { allOf, visibleWhere } from "@/lib/data/visibility";
import { cardMarkOf } from "./card-marks";
import type { HeardWord } from "./heard";
import { performedAtListedShowWhere, quotedWhere } from "./where";

/**
 * The performances the song list reads: each one a segment, so a filter can ask who was there for
 * that song, not only for its show. `summariesOfSongs` counts those that pass the filter.
 */
export interface SongPerformance {
  workId: number;
  /** The segment of the song; for a quote, the segment that quotes it. */
  segmentId: number;
  setId: number;
  showId: number;
  /** The segment's own delivery; null when it has the work's default. The singer rule reads it. */
  delivery: Delivery | null;
  /**
   * Null for a counted play (`countedPlayWhere`). Else how the song was heard: a heard word, or the
   * type of a show that does not count, in lower case ("studio session"; item 189).
   */
  heard: string | null;
  /** The song is quoted inside another segment: no one is named as its singer. */
  quoted: boolean;
}

const HEARD_ORDER: readonly HeardWord[] = ["fragment", "quote", "aborted", "soundcheck"];

/**
 * Every performance of a public song at a listed show: its segments, of any extent, set type and
 * show type (`performedAtListedShowWhere`), and its quotes at counted shows (`quotedWhere`). Three
 * flat queries, whatever the number of performances.
 */
export async function songPerformances(db: PrismaClient): Promise<SongPerformance[]> {
  const [segments, quotes, sets] = await Promise.all([
    db.segment.findMany({ where: allOf(performedAtListedShowWhere(), { workId: { not: null }, work: visibleWhere("work") }), select: { id: true, workId: true, setId: true, extent: true, delivery: true } }),
    db.reference.findMany({ where: allOf(quotedWhere(null), { to: { work: { is: visibleWhere("work") } } }), select: { toId: true, fromId: true, from: { select: { segment: { select: { setId: true } } } } } }),
    db.set.findMany({ select: { id: true, showId: true, setType: { select: { includeInStats: true } }, show: { select: { showType: { select: { name: true, includeInStats: true } } } } } }),
  ]);
  const setOf = new Map(sets.map((set) => [set.id, set]));
  const out: SongPerformance[] = [];
  for (const { id, workId, setId, extent, delivery } of segments) {
    const set = setOf.get(setId);
    if (workId === null || !set) continue;
    const { name, includeInStats: showCounts } = set.show.showType;
    const mark = cardMarkOf(extent, { setCounts: set.setType.includeInStats, showCounts });
    const heard = !showCounts ? name.toLowerCase() : mark === "played" ? null : mark;
    out.push({ workId, segmentId: id, setId, showId: set.showId, delivery, heard, quoted: false });
  }
  for (const { toId, fromId, from } of quotes) {
    const set = from.segment ? setOf.get(from.segment.setId) : undefined;
    if (set) out.push({ workId: toId, segmentId: fromId, setId: set.id, showId: set.showId, delivery: null, heard: "quote", quoted: true });
  }
  return out;
}

/** A song's row in the song list, from the performances that pass the filters. */
export interface SongSummary {
  /** The counted shows with a counted play among them, once per show. */
  timesPlayed: number;
  /** With no counted play: how it was heard, each once, in `HEARD_ORDER` and then the show types (HSA-581). */
  heardKinds: string[];
  /** The first and the last show of the counted plays; with none, of the shows where it was heard. */
  first: number;
  last: number;
  /** Their places in the show index, for a sort by them (internal). */
  firstPosition: number;
  lastPosition: number;
}

/**
 * The summary of each song with a performance among these: its counted plays, or, for a song with
 * none, how and where it was only heard. Given every performance, a song's plays are those of
 * `allWorkSummaries`. The show index is the only read.
 */
export async function summariesOfSongs(db: PrismaClient, performances: readonly SongPerformance[]): Promise<Map<number, SongSummary>> {
  const index = await showIndex(db);
  const ofWork = new Map<number, SongPerformance[]>();
  for (const one of performances) {
    const list = ofWork.get(one.workId);
    if (list) list.push(one);
    else ofWork.set(one.workId, [one]);
  }
  const out = new Map<number, SongSummary>();
  for (const [workId, all] of ofWork) {
    const played = all.filter((one) => one.heard === null);
    const shows = index.sort([...new Set((played.length > 0 ? played : all).map((one) => one.showId))], (id) => id);
    const [first, last] = [shows[0], shows[shows.length - 1]];
    const kinds = new Set(played.length > 0 ? [] : all.flatMap((one) => one.heard ?? []));
    const words: string[] = HEARD_ORDER.filter((word) => kinds.has(word));
    out.set(workId, {
      timesPlayed: played.length > 0 ? shows.length : 0,
      heardKinds: [...words, ...[...kinds].filter((kind) => !words.includes(kind)).sort()],
      first,
      last,
      firstPosition: index.positionOf(first) ?? 0,
      lastPosition: index.positionOf(last) ?? 0,
    });
  }
  return out;
}
