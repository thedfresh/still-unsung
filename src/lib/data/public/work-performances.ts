import { cache } from "react";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { neighboursOf } from "@/lib/works/neighbours";
import { workPlaysAndSummary } from "@/lib/data/counting";
import { yearChart } from "@/lib/data/counting/year-chart";
import { bandGroup } from "@/lib/band-group";
import { bandOfSet, setLabelOf } from "@/lib/data/labels";
import { showBandTheme } from "@/lib/band-theme";
import { showsWithRecording } from "@/lib/data/shows/public-list";
import { showTypeNote } from "@/lib/data/wording";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { loadPerformanceShows, loadShowSegments, type ShowSegmentRow } from "./work-plays";
import type { PublicPerformance, PublicPerformances } from "./work-types";

type ShowBand = Awaited<ReturnType<typeof loadPerformanceShows>>[number]["band"];

/** The set's name and band of a row's segment: the set's own public band, else the show's (`bandOfSet`). */
function setFacts(segment: ShowSegmentRow | undefined, showBand: ShowBand | undefined): Pick<PublicPerformance, "band" | "set"> {
  const band = bandOfSet(segment?.set.band, showBand);
  return { band: band && { name: band.name, slug: band.slug }, set: segment ? setLabelOf(segment.set.setType) : null };
}

/**
 * Every time the work was played, by the counting module (`workPlaysAndSummary`, one read; a work
 * of any kind counts its own readings): every instance, in the show order (the page's table sorts
 * them in the browser, HSA-557), with its band, set, the song before and after, the gap since the counted play before and
 * the mark (only, first, final). The instances that do not count (a fragment, an aborted
 * start, a quote, a tease, a soundcheck) are in the list, each marked by its kind, with no gap and
 * no effect on the gap of the next counted play. A fixed number of queries, whatever the number
 * of shows.
 */
async function readPublicWorkPerformances(workId: number, db: PrismaClient): Promise<PublicPerformances> {
  const { plays, summary } = await workPlaysAndSummary(db, workId, { anyKind: true });
  const showIds = plays.map((play) => play.showId);
  const [showRows, recorded] = await Promise.all([loadPerformanceShows(db, showIds), showsWithRecording(db, showIds)]);
  const labels = await showLabelsFor(db, showRows);
  const bands = new Map(showRows.map((row) => [row.id, row.band]));
  // The plays come in the show order.
  // A row at a show whose type does not count is named by that type ("studio session", item 189).
  const dated = plays.flatMap((play) => {
    const show = labels.get(play.showId);
    const kind = play.kind === "uncounted show" ? (play.showType ?? "show").toLowerCase() : play.kind;
    const showKind = play.kind === "uncounted show" && play.showType ? showTypeNote(play.showType) : null;
    return show ? [{ ...play, kind, showKind, show }] : [];
  });
  const played = dated.filter((play) => play.kind === "played");
  const segments = dated.length > 0 ? await loadShowSegments(db, dated.map((play) => play.showId)) : [];
  const segmentById = new Map(segments.map((segment) => [segment.id, segment]));
  const sides = neighboursOf(segments, dated.map((play) => ({ ...play, workId })));
  const everyRow: PublicPerformance[] = dated.map((play) => ({
    show: play.show,
    segmentId: play.segmentId,
    before: sides.get(play.segmentId)?.before ?? null,
    after: sides.get(play.segmentId)?.after ?? null,
    gap: play.gap,
    kind: play.kind,
    showKind: play.showKind,
    hasRecording: recorded.has(play.showId),
    mark: play.mark,
    ...setFacts(segmentById.get(play.segmentId), bands.get(play.showId)),
    showBand: showBandTheme(bands.get(play.showId)),
  }));
  const firstHeard = dated[0];
  const gapShow = summary.longestGap && labels.get(summary.longestGap.showId);
  const gapFrom = summary.longestGap && labels.get(summary.longestGap.fromShowId);
  return {
    total: played.length,
    segmentCount: summary.segmentCount,
    heardCount: dated.length - played.length,
    first: played[0]?.show ?? null,
    last: played[played.length - 1]?.show ?? null,
    firstHeard: firstHeard ? { show: firstHeard.show, how: firstHeard.kind } : null,
    longestGap: summary.longestGap && gapShow && gapFrom ? { gap: summary.longestGap.gap, from: gapFrom, show: gapShow } : null,
    rows: everyRow,
    yearChart: yearChart(everyRow.map((row) => ({ year: row.show.date.dateYear, group: bandGroup(row.showBand) }))),
  };
}

const performancesOnce = cache(readPublicWorkPerformances);

/** Every time the work was played, read once per request: `generateMetadata` and the page share the one read. */
export function getPublicWorkPerformances(workId: number, db: PrismaClient = getPrisma()): Promise<PublicPerformances> {
  return performancesOnce(workId, db);
}
