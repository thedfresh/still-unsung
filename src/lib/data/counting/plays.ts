import { cache } from "react";
import type { Certainty, Prisma, PrismaClient } from "@/generated/prisma/client";
import { isBustout, longestGap, markPlays, playCounts, type LongestGap, type PlayCount, type PlayMark } from "@/lib/counting";
import { getPrisma } from "@/lib/db";
import { segmentOrderBy, showIndex } from "@/lib/data/order";
import { allOf, visibleWhere } from "@/lib/data/visibility";
import type { ShowRule, ShowSpan } from "./shows";
import { HEARD_SELECT, heardWord, type HeardWord } from "./heard";
import { atUncountedShowWhere, countedPlayWhere, heardWhere, performedAtListedShowWhere, quotedWhere, showWithCountedPlayWhere } from "./where";

/**
 * The counts of works (HSA-292; the design's module 2.11), on the rules of `where.ts`:
 *
 * - **Times played**: the counted shows with at least one counted play of the work. Once per show,
 *   however the song is split.
 * - **Debut, last play**: the first and the last of those shows in the show order.
 * - **Gap**: the counted shows with a counted play of any work (the play index) between two plays.
 * - **Heard**: a fragment, an aborted segment, a soundcheck segment or a quote. Never a play: it
 *   has no gap and does not move the next one.
 * - **Mark**: each play is only, first or final (`playMark` in `@/lib/counting`), set once in `markPlays`.
 */

/**
 * The play index: the ids of the counted shows that have a counted play, in the show order. The
 * ruler a gap is measured on. `places` gives the place of a show on it, from 0.
 */
export interface PlayIndex {
  order: number[];
  places: Map<number, number>;
}

async function readPlayIndex(db: PrismaClient): Promise<PlayIndex> {
  const [index, rows] = await Promise.all([
    showIndex(db),
    // Top-down from the show: the same pieces as `countedPlayWhere`, with no join back (HSA-295).
    db.show.findMany({ where: showWithCountedPlayWhere(), select: { id: true } }),
  ]);
  const order = index.sort(rows, (row) => row.id).map((row) => row.id);
  return { order, places: new Map(order.map((id, at) => [id, at])) };
}

const perRequest = cache(readPlayIndex);

/** The play index for this request: one whole-archive pass, kept for the request (like `showIndex`). */
export function playIndex(db: PrismaClient = getPrisma()): Promise<PlayIndex> {
  return perRequest(db);
}

export interface WorkPlay {
  showId: number;
  /** The first counted segment of the work in the show; for a heard row, the first segment heard (or the quoting one). */
  segmentId: number;
  /** "played" for a counted play, "uncounted show" for a row at a show whose type does not count (item 189), else the word for how it was heard. */
  kind: "played" | HeardWord | "uncounted show";
  /** The show's type for an "uncounted show" row ("Studio Session"); null for any other row. */
  showType: string | null;
  /** How sure we are the segment was played (item 126): a probable play counts. */
  playedCertainty: Certainty;
  /** The shows of the play index since the previous play. Null for the debut, a heard row, or a play off the index. */
  gap: number | null;
  debut: boolean;
  last: boolean;
  /** Only, first or final (the counting module's `playMark`); null for other rows. */
  mark: PlayMark;
  /** The first row: the first time the work was heard or played. */
  firstHeard: boolean;
}

export interface WorkPlayOptions {
  /** Add the shows where the work was only heard, each in its place, with no gap. */
  includeHeard?: boolean;
  /** The work's own page: count a work of any kind (a poem's readings) by the same rule. */
  anyKind?: boolean;
  /** The play index, when the caller has read it already (outside a request, nothing keeps it). */
  ruler?: PlayIndex;
}

interface ShowRow {
  showId: number;
  segmentId: number;
  kind: WorkPlay["kind"];
  playedCertainty: Certainty;
  showType?: string;
}

/** The first row of each show for each work, keeping the order the rows came in. */
function firstPerShow(rows: (ShowRow & { workId: number })[], into: Map<number, Map<number, ShowRow>>): void {
  for (const { workId, ...row } of rows) {
    const shows = into.get(workId) ?? new Map<number, ShowRow>();
    into.set(workId, shows);
    if (!shows.has(row.showId)) shows.set(row.showId, row);
  }
}

/** A count of a work reads only a public work: a private work is in no public count. */
const ofWorks = (workIds: number[]) => ({ workId: { in: workIds }, work: visibleWhere("work") });

/** The rows of each work in `workIds`: the one read for one work or many. */
async function readWorkRows(db: PrismaClient, workIds: number[], { includeHeard = false, anyKind = false }: WorkPlayOptions) {
  const orderBy = segmentOrderBy();
  const select = { ...HEARD_SELECT, workId: true } as const;
  const [played, heard, quotes, elsewhere] = await Promise.all([
    db.segment.findMany({ where: allOf(countedPlayWhere({ anyKind }), ofWorks(workIds)), orderBy, select }),
    includeHeard ? db.segment.findMany({ where: allOf(heardWhere({ anyKind }), ofWorks(workIds)), orderBy, select }) : [],
    includeHeard
      ? db.reference.findMany({
          where: allOf(quotedWhere(workIds), { to: { work: { is: visibleWhere("work") } } }),
          orderBy: { id: "asc" },
          select: { fromId: true, toId: true, from: { select: { segment: { select: { playedCertainty: true, set: { select: { showId: true } } } } } } },
        })
      : [],
    includeHeard
      ? db.segment.findMany({ where: allOf(atUncountedShowWhere({ anyKind }), ofWorks(workIds)), orderBy, select: { ...select, set: { select: { showId: true, show: { select: { showType: { select: { name: true } } } } } } } })
      : [],
  ]);
  const byWork = new Map<number, Map<number, ShowRow>>();
  const playedSegments = new Map<number, number>();
  for (const row of played) playedSegments.set(row.workId!, (playedSegments.get(row.workId!) ?? 0) + 1);
  firstPerShow(played.map((row) => ({ workId: row.workId!, showId: row.set.showId, segmentId: row.id, kind: "played", playedCertainty: row.playedCertainty })), byWork);
  firstPerShow(heard.map((row) => ({ workId: row.workId!, showId: row.set.showId, segmentId: row.id, kind: heardWord(row), playedCertainty: row.playedCertainty })), byWork);
  firstPerShow(
    quotes.flatMap((row) => {
      const segment = row.from.segment;
      return segment ? [{ workId: row.toId, showId: segment.set.showId, segmentId: row.fromId, kind: "quote" as const, playedCertainty: segment.playedCertainty }] : [];
    }),
    byWork,
  );
  firstPerShow(
    elsewhere.map((row) => ({ workId: row.workId!, showId: row.set.showId, segmentId: row.id, kind: "uncounted show" as const, playedCertainty: row.playedCertainty, showType: row.set.show.showType?.name ?? "Show" })),
    byWork,
  );
  return { byWork, playedSegments };
}

/**
 * The work's plays: one row per counted show with a counted play, in the show order, with its
 * gap, debut and last play. `includeHeard` adds the shows where the work was only heard. Four
 * queries at most (the plays, the heard segments, the quotes, the show index) and the play index.
 */
export async function workPlays(db: PrismaClient, workId: number, options: WorkPlayOptions = {}): Promise<WorkPlay[]> {
  return (await readWork(db, workId, options)).plays;
}

/** The plays of each work in `workIds`: the one path of `workPlays`, `workSummary` and `showStats`. */
async function readWorks(db: PrismaClient, workIds: number[], options: WorkPlayOptions) {
  const [index, ruler, { byWork, playedSegments }] = await Promise.all([showIndex(db), options.ruler ?? playIndex(db), readWorkRows(db, workIds, options)]);
  const out = new Map<number, { plays: WorkPlay[]; playedSegments: number }>();
  for (const workId of workIds) {
    const rows = [...(byWork.get(workId)?.values() ?? [])];
    const sorted = index.sort(rows, (row) => row.showId).map((row) => ({ ...row, countedPlay: row.kind === "played", countedHeard: true }));
    const plays = markPlays(sorted, ruler.places).map(
      (row): WorkPlay => ({
        showId: row.showId,
        segmentId: row.segmentId,
        kind: row.kind,
        showType: row.showType ?? null,
        playedCertainty: row.playedCertainty,
        gap: row.gap,
        debut: row.debut,
        last: row.lastPlay,
        mark: row.mark,
        firstHeard: row.firstHeard,
      }),
    );
    out.set(workId, { plays, playedSegments: playedSegments.get(workId) ?? 0 });
  }
  return out;
}

async function readWork(db: PrismaClient, workId: number, options: WorkPlayOptions) {
  return (await readWorks(db, [workId], options)).get(workId)!;
}

/** What the Details view shows of one song row: its gap and whether it is the work's debut. */
export interface ShowWorkStat {
  /** The first counted segment of the work in the show: the one row that has a gap. */
  segmentId: number;
  /** The counted shows with a play between this play and the previous one. Null for a debut. */
  gap: number | null;
  debut: boolean;
  /** Only, first or final: the same mark as the song page's row for this show (`WorkPlay.mark`). */
  mark: PlayMark;
  /** A comeback: the gap is `BUSTOUT_GAP` shows or more (HSA-325). */
  bustout: boolean;
  /** The counts the Complete view shows for this play, past the user's thresholds (`playCounts`, HSA-568). */
  counts: PlayCount[];
}

/**
 * The stats of a whole show: for each work with a counted play in it, the gap, debut and mark at this
 * show, keyed by work id. It reads the same rows as `workPlays`: one query for the show's counted
 * segments, then one read for all those works. No query for each row.
 */
export async function showStats(db: PrismaClient, showId: number): Promise<Map<number, ShowWorkStat>> {
  const segments = await db.segment.findMany({
    where: allOf(countedPlayWhere(), { set: { showId }, workId: { not: null }, work: visibleWhere("work") }),
    select: { workId: true },
  });
  const workIds = [...new Set(segments.map((segment) => segment.workId!))];
  const out = new Map<number, ShowWorkStat>();
  if (workIds.length === 0) return out;
  for (const [workId, { plays }] of await readWorks(db, workIds, {})) {
    // Without the heard rows, every row is a counted play: its place in the list is its number.
    const at = plays.findIndex((one) => one.showId === showId);
    const play = plays[at];
    if (play) {
      const counts = playCounts({ number: at + 1, plays: plays.length, gap: play.gap });
      out.set(workId, { segmentId: play.segmentId, gap: play.gap, debut: play.debut, mark: play.mark, bustout: isBustout(play.gap), counts });
    }
  }
  return out;
}

export interface WorkSummary {
  /** The counted shows with a counted play. */
  timesPlayed: number;
  /** The debut and the last play: show ids, null when never played. */
  first: number | null;
  last: number | null;
  /** The first show where the work was heard or played. */
  firstHeard: number | null;
  /** The shows where the work was only heard. */
  heardCount: number;
  /** The counted segments of the work: a split song has more segments than shows. */
  segmentCount: number;
  /** The longest gap between two plays, and the show of the play that ends it (`longestGap`). Null with fewer than two plays. */
  longestGap: LongestGap | null;
}

/** The summary of rows read with the heard rows: the one builder of `WorkSummary`. */
function summaryOf(plays: WorkPlay[], playedSegments: number): WorkSummary {
  const played = plays.filter((row) => row.kind === "played");
  return {
    timesPlayed: played.length,
    first: played[0]?.showId ?? null,
    last: played.at(-1)?.showId ?? null,
    firstHeard: plays[0]?.showId ?? null,
    heardCount: plays.length - played.length,
    segmentCount: playedSegments,
    longestGap: longestGap(played),
  };
}

/** The summary of one work, from the same rows as `workPlays`. */
export async function workSummary(db: PrismaClient, workId: number, options: Pick<WorkPlayOptions, "anyKind"> = {}): Promise<WorkSummary> {
  const { plays, playedSegments } = await readWork(db, workId, { ...options, includeHeard: true });
  return summaryOf(plays, playedSegments);
}

/**
 * The work's plays with the heard rows, and its summary, from one read: the song page needs both,
 * so it never reads the rows twice.
 */
export async function workPlaysAndSummary(db: PrismaClient, workId: number, options: Pick<WorkPlayOptions, "anyKind"> = {}): Promise<{ plays: WorkPlay[]; summary: WorkSummary }> {
  const { plays, playedSegments } = await readWork(db, workId, { ...options, includeHeard: true });
  return { plays, summary: summaryOf(plays, playedSegments) };
}

/** The IDs of the counted shows with a counted play of any of these works. One query. The show list's song filter reads `listedShowsWithWorks` (item 189). */
export async function showsWithPlays(db: PrismaClient, workIds: number[]): Promise<number[]> {
  const rows = await db.show.findMany({ where: showWithCountedPlayWhere({ workId: { in: workIds } }), select: { id: true } });
  return rows.map((row) => row.id);
}

/** Some shows of a work in the show order, with the first and the last of them. */
interface WorkShowSpan {
  first: number;
  last: number;
  /** The places of the first and the last show in the show index, for a sort by them (internal). */
  firstPosition: number;
  lastPosition: number;
  /** The shows it was played (or heard) at, in the show order. */
  showIds: number[];
  /** The place of each of `showIds` in the show index (internal). */
  positions: number[];
}

export interface WorkPlaysSummary extends WorkShowSpan {
  workId: number;
  timesPlayed: number;
}

/**
 * For every public work with a counted play: times played, the debut and the last play, and the shows.
 * One whole-archive pass (two queries and the show index), for the song list and its filters. With
 * `every`, every work and every show where one of its segments sits, counted or not (the admin list, HSA-435).
 */
export async function allWorkSummaries(db: PrismaClient, rule: ShowRule = "counted"): Promise<Map<number, WorkPlaysSummary>> {
  return summariesOf(db, rule === "counted" ? allOf(countedPlayWhere(), { workId: { not: null }, work: visibleWhere("work") }) : { workId: { not: null } });
}

/**
 * For every work, public or not, of any kind: times played, the debut and the last play, by the
 * rule of the work's own page (`workPlaysAndSummary` with `anyKind`). A public work reads the same
 * number as its public page. One whole-archive pass, for the admin song list (HSA-531).
 */
export async function workPageSummaries(db: PrismaClient): Promise<Map<number, WorkPlaysSummary>> {
  return summariesOf(db, allOf(countedPlayWhere({ anyKind: true }), { workId: { not: null } }));
}

/** The summaries of the works of the segments that pass `where`: two queries and the show index. */
async function summariesOf(db: PrismaClient, where: Prisma.SegmentWhereInput): Promise<Map<number, WorkPlaysSummary>> {
  const [index, showsOf] = await Promise.all([showIndex(db), showsByWork(db, where)]);
  const out = new Map<number, WorkPlaysSummary>();
  for (const [workId, shows] of showsOf) {
    const span = showSpanOf(index, shows);
    out.set(workId, { workId, timesPlayed: span.showIds.length, ...span });
  }
  return out;
}

/** The shows of each work among the segments that pass `where`. Two queries. */
async function showsByWork(db: PrismaClient, where: Prisma.SegmentWhereInput): Promise<Map<number, Set<number>>> {
  const [pairs, sets] = await Promise.all([db.segment.groupBy({ by: ["workId", "setId"], where }), db.set.findMany({ select: { id: true, showId: true } })]);
  const showOf = new Map(sets.map((set) => [set.id, set.showId]));
  const showsOf = new Map<number, Set<number>>();
  for (const pair of pairs) {
    const showId = showOf.get(pair.setId);
    if (pair.workId === null || showId === undefined) continue;
    showsOf.set(pair.workId, (showsOf.get(pair.workId) ?? new Set()).add(showId));
  }
  return showsOf;
}

/** The span of shows already in the show order, at least one. */
function spanOf(showIds: number[], positions: number[]): WorkShowSpan {
  const end = showIds.length - 1;
  return { first: showIds[0], last: showIds[end], firstPosition: positions[0], lastPosition: positions[end], showIds, positions };
}

/** A work's shows in the show order, with the first and the last and their places in the index (for a sort). */
function showSpanOf(index: Awaited<ReturnType<typeof showIndex>>, shows: Set<number>): WorkShowSpan {
  const showIds = index.sort([...shows], (id) => id);
  return spanOf(showIds, showIds.map((id) => index.positionOf(id) ?? 0));
}

/** The part of a span at these shows, or null when none of its shows is among them. */
function spanWithin(span: WorkShowSpan, shows: ReadonlySet<number>): WorkShowSpan | null {
  const kept = span.showIds.flatMap((id, at) => (shows.has(id) ? [at] : []));
  return kept.length === 0 ? null : spanOf(kept.map((at) => span.showIds[at]), kept.map((at) => span.positions[at]));
}

/**
 * A work's plays at these shows only: the count and the first and last show follow the shows. For
 * a filter of the song list ("Sung by", "Played with"). Null with no counted play at any of them.
 */
export function playsWithin(summary: WorkPlaysSummary, shows: ReadonlySet<number>): WorkPlaysSummary | null {
  const span = spanWithin(summary, shows);
  return span && { workId: summary.workId, timesPlayed: span.showIds.length, ...span };
}

/** A public work's heard instances, for a song with no counted play (HSA-581). */
export interface WorkHeardSummary extends WorkShowSpan {
  workId: number;
  /**
   * How it was heard, each once: the heard words in the order of `HEARD_ORDER`, then the type of a
   * show that does not count, in lower case ("studio session"; item 189).
   */
  kinds: string[];
  /** How it was heard at each show, by the show's ID. */
  kindsAt: ReadonlyMap<number, ReadonlySet<string>>;
}

const HEARD_ORDER: readonly HeardWord[] = ["fragment", "quote", "aborted", "soundcheck"];

/** A heard summary of the shows of the span, its kinds in the order of `WorkHeardSummary.kinds`. */
function heardSummaryOf(workId: number, kindsAt: WorkHeardSummary["kindsAt"], span: WorkShowSpan): WorkHeardSummary {
  const kinds = new Set(span.showIds.flatMap((id) => [...(kindsAt.get(id) ?? [])]));
  const heardKinds: string[] = HEARD_ORDER.filter((kind) => kinds.has(kind));
  return { workId, kinds: [...heardKinds, ...[...kinds].filter((kind) => !heardKinds.includes(kind)).sort()], kindsAt, ...span };
}

/** How a work was heard at these shows only, as `playsWithin`. Null when it was not heard at any of them. */
export function heardWithin(summary: WorkHeardSummary, shows: ReadonlySet<number>): WorkHeardSummary | null {
  const span = spanWithin(summary, shows);
  return span && heardSummaryOf(summary.workId, summary.kindsAt, span);
}

/**
 * For every public work heard at a counted show (`heardWhere`, `quotedWhere`) or performed at a
 * show whose type does not count (a studio session, `atUncountedShowWhere`; item 189): how, and the
 * first and last such show. The song list shows them for a song with no counted play, which counts
 * in nothing (HSA-581). Three queries and the show index.
 */
export async function allHeardSummaries(db: PrismaClient): Promise<Map<number, WorkHeardSummary>> {
  const [index, heard, quotes, elsewhere] = await Promise.all([
    showIndex(db),
    db.segment.findMany({ where: allOf(heardWhere(), { workId: { not: null }, work: visibleWhere("work") }), select: { ...HEARD_SELECT, workId: true } }),
    db.reference.findMany({
      where: allOf(quotedWhere(null), { to: { work: { is: visibleWhere("work") } } }),
      select: { toId: true, from: { select: { segment: { select: { set: { select: { showId: true } } } } } } },
    }),
    db.segment.findMany({
      where: allOf(atUncountedShowWhere(), { workId: { not: null }, work: visibleWhere("work") }),
      select: { workId: true, set: { select: { showId: true, show: { select: { showType: { select: { name: true } } } } } } },
    }),
  ]);
  const found = new Map<number, Map<number, Set<string>>>();
  const add = (workId: number, showId: number, kind: string) => {
    const kindsAt = found.get(workId) ?? new Map<number, Set<string>>();
    kindsAt.set(showId, (kindsAt.get(showId) ?? new Set<string>()).add(kind));
    found.set(workId, kindsAt);
  };
  for (const row of heard) if (row.workId !== null) add(row.workId, row.set.showId, heardWord(row));
  for (const row of quotes) {
    const showId = row.from.segment?.set.showId;
    if (showId !== undefined) add(row.toId, showId, "quote");
  }
  for (const row of elsewhere) if (row.workId !== null) add(row.workId, row.set.showId, (row.set.show.showType?.name ?? "show").toLowerCase());
  const out = new Map<number, WorkHeardSummary>();
  for (const [workId, kindsAt] of found) out.set(workId, heardSummaryOf(workId, kindsAt, showSpanOf(index, new Set(kindsAt.keys()))));
  return out;
}

/**
 * The listed shows where each public song was performed, of any show type, any extent and any set
 * type (items 189, 222): a studio session or a fragment counts here. It decides which "Played
 * with" names find a song, never a count (`allWorkSummaries` counts). Two queries.
 */
export async function performedShowsByWork(db: PrismaClient): Promise<Map<number, Set<number>>> {
  return showsByWork(db, allOf(performedAtListedShowWhere(), { workId: { not: null }, work: visibleWhere("work") }));
}

/** Why the song's "Played at N shows" leaves a row of its performance list out (HSA-535). */
export type PerformanceTag = "private" | "fragment" | "not counted";

/**
 * The tag of a row of a song's performance list (HSA-535). The header counts shows by the rule of
 * `workShowSpan`; the list holds every segment. `counts` is true for the one row that brings its
 * show into the count. A row left out is "private" at a show readers do not see, "fragment" for a
 * fragment, else "not counted" (a second play at one show, a soundcheck, a studio session).
 */
export function performanceTag(row: { counts: boolean; publicShow: boolean; extent: string }): PerformanceTag | null {
  if (row.counts) return null;
  if (!row.publicShow) return "private";
  return row.extent === "FRAGMENT" ? "fragment" : "not counted";
}

/**
 * The song screen's "Played at N shows · first–last" (HSA-535): the shows of the work's own page,
 * the same rule as the song list's Shows column (`workPageSummaries`), with the years of the first
 * and last of them that have a year. One query and the show index.
 */
export async function workShowSpan(db: PrismaClient, workId: number): Promise<ShowSpan> {
  const [index, sets] = await Promise.all([showIndex(db), db.set.findMany({ where: { segments: { some: allOf(countedPlayWhere({ anyKind: true }), { workId }) } }, select: { showId: true } })]);
  const showIds = new Set(sets.map((set) => set.showId));
  return { shows: showIds.size, ...index.yearSpan(showIds) };
}
