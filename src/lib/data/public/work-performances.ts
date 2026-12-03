import { cutPage } from "@/lib/lists/pages";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { neighboursOf } from "@/lib/works/neighbours";
import { orderByGap, type PerformanceSort } from "@/lib/works/performance-order";
import { workPlays, workSummary } from "@/lib/data/counting";
import { showLabelOf } from "@/lib/data/labels";
import { loadShowLabels, loadShowSegments } from "./work-plays";
import type { PublicPerformances } from "./work-types";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PERFORMANCES_PER_PAGE = 200;

export interface PerformanceOptions {
  page?: number;
  /** The checkbox "Include fragments, quotes, teases and soundchecks": add the heard rows. */
  all?: boolean;
  sort?: PerformanceSort;
}

/**
 * Every time the work was played, by the counting module (`workPlays` and `workSummary`; a work of
 * any kind counts its own readings): one row per show, in the show order or by gap, with the song
 * before and after and the gap since the time before (P8). With `all`, the shows where it was only
 * heard (a fragment, an aborted start, a quote, a soundcheck) join in date order, each marked, with
 * no gap. A fixed number of queries, whatever the number of shows. The neighbours are read for the
 * rows of the asked page only.
 */
export async function getPublicWorkPerformances(workId: number, options: PerformanceOptions = {}, db: PrismaClient = getPrisma()): Promise<PublicPerformances> {
  const { page = 1, all = false, sort = "date" } = options;
  const [plays, summary] = await Promise.all([workPlays(db, workId, { anyKind: true, includeHeard: true }), workSummary(db, workId, { anyKind: true })]);
  const labelRows = await loadShowLabels(db, plays.map((play) => play.showId));
  const labels = new Map(labelRows.map((row) => [row.id, showLabelOf(row)]));
  // The plays come in the show order.
  const dated = plays.flatMap((play) => {
    const show = labels.get(play.showId);
    return show ? [{ ...play, show }] : [];
  });
  const played = dated.filter((play) => play.kind === "played");
  const wanted = orderByGap(all ? dated : played, sort);
  const { rows: shown, page: current, pages } = cutPage(wanted, page, PERFORMANCES_PER_PAGE);
  const segments = shown.length > 0 ? await loadShowSegments(db, shown.map((play) => play.showId)) : [];
  const sides = neighboursOf(segments, shown.map((play) => ({ ...play, workId })));
  const firstHeard = dated[0];
  return {
    total: played.length,
    segmentCount: summary.segmentCount,
    heardCount: dated.length - played.length,
    first: played[0]?.show ?? null,
    last: played[played.length - 1]?.show ?? null,
    firstHeard: firstHeard ? { show: firstHeard.show, how: firstHeard.kind } : null,
    includesHeard: all,
    rows: shown.map((play) => ({
      show: play.show,
      segmentId: play.segmentId,
      before: sides.get(play.segmentId)?.before ?? null,
      after: sides.get(play.segmentId)?.after ?? null,
      gap: play.gap,
      kind: play.kind,
      probable: play.playedCertainty === "PROBABLE",
    })),
    rowCount: wanted.length,
    page: current,
    pages,
  };
}
