import { cutPage } from "@/lib/lists/pages";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { neighboursOf } from "@/lib/works/neighbours";
import { orderByGap, type PerformanceSort } from "@/lib/works/performance-order";
import { workPlaysAndSummary } from "@/lib/data/counting";
import { bandOfSet, setLabelOf } from "@/lib/data/labels";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { loadPerformanceShows, loadShowSegments, type ShowSegmentRow } from "./work-plays";
import type { PublicPerformance, PublicPerformances } from "./work-types";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PERFORMANCES_PER_PAGE = 200;

export interface PerformanceOptions {
  page?: number;
  /** The checkbox "Include fragments, quotes, teases and soundchecks": add the heard rows. */
  all?: boolean;
  sort?: PerformanceSort;
}

type ShowBand = Awaited<ReturnType<typeof loadPerformanceShows>>[number]["band"];

/** The set's name and band of a row's segment: the set's own public band, else the show's (`bandOfSet`). */
function setFacts(segment: ShowSegmentRow | undefined, showBand: ShowBand | undefined): Pick<PublicPerformance, "band" | "set"> {
  const band = bandOfSet(segment?.set.band, showBand);
  return { band: band && { name: band.name, slug: band.slug }, set: segment ? setLabelOf(segment.set.setType) : null };
}

/**
 * Every time the work was played, by the counting module (`workPlaysAndSummary`, one read; a work
 * of any kind counts its own readings): one row per show, in the show order or by gap, with its
 * band, set, the song before and after, the gap since the time before and the mark (only, first,
 * final) (P8, P10). With `all`, the shows where it was only heard (a fragment, an aborted start, a
 * quote, a soundcheck) join in date order, each marked, with no gap. A fixed number of queries,
 * whatever the number of shows. The segments are read for the rows of the asked page only.
 */
export async function getPublicWorkPerformances(workId: number, options: PerformanceOptions = {}, db: PrismaClient = getPrisma()): Promise<PublicPerformances> {
  const { page = 1, all = false, sort = "date" } = options;
  const { plays, summary } = await workPlaysAndSummary(db, workId, { anyKind: true });
  const showRows = await loadPerformanceShows(db, plays.map((play) => play.showId));
  const labels = await showLabelsFor(db, showRows);
  const bands = new Map(showRows.map((row) => [row.id, row.band]));
  // The plays come in the show order.
  const dated = plays.flatMap((play) => {
    const show = labels.get(play.showId);
    return show ? [{ ...play, show }] : [];
  });
  const played = dated.filter((play) => play.kind === "played");
  const wanted = orderByGap(all ? dated : played, sort);
  const { rows: shown, page: current, pages } = cutPage(wanted, page, PERFORMANCES_PER_PAGE);
  const segments = shown.length > 0 ? await loadShowSegments(db, shown.map((play) => play.showId)) : [];
  const segmentById = new Map(segments.map((segment) => [segment.id, segment]));
  const sides = neighboursOf(segments, shown.map((play) => ({ ...play, workId })));
  const firstHeard = dated[0];
  const gapShow = summary.longestGap && labels.get(summary.longestGap.showId);
  return {
    total: played.length,
    segmentCount: summary.segmentCount,
    heardCount: dated.length - played.length,
    first: played[0]?.show ?? null,
    last: played[played.length - 1]?.show ?? null,
    firstHeard: firstHeard ? { show: firstHeard.show, how: firstHeard.kind } : null,
    longestGap: summary.longestGap && gapShow ? { gap: summary.longestGap.gap, show: gapShow } : null,
    includesHeard: all,
    rows: shown.map((play) => ({
      show: play.show,
      segmentId: play.segmentId,
      before: sides.get(play.segmentId)?.before ?? null,
      after: sides.get(play.segmentId)?.after ?? null,
      gap: play.gap,
      kind: play.kind,
      probable: play.playedCertainty === "PROBABLE",
      mark: play.mark,
      ...setFacts(segmentById.get(play.segmentId), bands.get(play.showId)),
    })),
    rowCount: wanted.length,
    page: current,
    pages,
  };
}
