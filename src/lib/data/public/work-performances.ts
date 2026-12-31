import { cache } from "react";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { neighboursOf } from "@/lib/works/neighbours";
import { workPlaysAndSummary } from "@/lib/data/counting";
import { getTimelineCards } from "@/lib/data/cards";
import { bandOfSet, setLabelOf } from "@/lib/data/labels";
import { showBandTheme } from "@/lib/band-theme";
import { showTypeNote } from "@/lib/data/wording";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { flagsOfShowIds } from "./chosen-shows";
import { loadPerformanceShows, loadShowSegments, type ShowSegmentRow } from "./work-plays";
import type { PublicPerformance, PublicPerformances, PublicWorkShows } from "./work-types";

type ShowBand = Awaited<ReturnType<typeof loadPerformanceShows>>[number]["band"];

/** The set's name and band of a row's segment: the set's own public band, else the show's (`bandOfSet`). */
function setFacts(segment: ShowSegmentRow | undefined, showBand: ShowBand | undefined): Pick<PublicPerformance, "band" | "set"> {
  const band = bandOfSet(segment?.set.band, showBand);
  return { band: band && { name: band.name, slug: band.slug }, set: segment ? setLabelOf(segment.set.setType) : null };
}

/**
 * Every time the work was played, by the counting module (`workPlaysAndSummary`, one read; a work
 * of any kind counts its own readings): one row for each show, in the show order, with its band, set, the song before and after, the gap since the counted play before and
 * the mark (only, first, final). The instances that do not count (a fragment, an aborted
 * start, a quote, a tease, a soundcheck) are in the list, each marked by its kind, with no gap and
 * no effect on the gap of the next counted play. A fixed number of queries, whatever the number
 * of shows.
 */
async function readPublicWorkPerformances(workId: number, db: PrismaClient): Promise<PublicPerformances> {
  const { plays, summary } = await workPlaysAndSummary(db, workId);
  const showIds = plays.map((play) => play.showId);
  const showRows = await loadPerformanceShows(db, showIds);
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
    mark: play.mark,
    ...setFacts(segmentById.get(play.segmentId), bands.get(play.showId)),
    showBand: showBandTheme(bands.get(play.showId)),
  }));
  const gapShow = summary.longestGap && labels.get(summary.longestGap.showId);
  const gapFrom = summary.longestGap && labels.get(summary.longestGap.fromShowId);
  return {
    total: played.length,
    first: played[0]?.show ?? null,
    last: played[played.length - 1]?.show ?? null,
    longestGap: summary.longestGap && gapShow && gapFrom ? { gap: summary.longestGap.gap, from: gapFrom, show: gapShow } : null,
    rows: everyRow,
  };
}

const performancesOnce = cache(readPublicWorkPerformances);

/** Every time the work was played, read once per request: `generateMetadata` and the page share the one read. */
export function getPublicWorkPerformances(workId: number, db: PrismaClient = getPrisma()): Promise<PublicPerformances> {
  return performancesOnce(workId, db);
}

/**
 * The shows of the page's rows as cards with their facts, for the list of dates and the full
 * setlists. Apart from the rows: the metadata, the Markdown copy and a song with one row draw none.
 */
export async function getPublicWorkShows(plays: Pick<PublicPerformances, "rows">, db: PrismaClient = getPrisma()): Promise<PublicWorkShows> {
  const ids = plays.rows.map((row) => row.show.id);
  const [rows, facts] = await Promise.all([getTimelineCards(ids, db), flagsOfShowIds(ids, db)]);
  return { rows, ...facts };
}
