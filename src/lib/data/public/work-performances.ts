import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { gapsOf, neighboursOf } from "@/lib/works/neighbours";
import { compareShowLabels } from "@/lib/works/song-words";
import { publicName } from "@/lib/data/visibility";
import { loadCountedShowOrder, loadShowLabels, loadShowSegments, loadWorkPlays, type ShowLabelRow } from "./work-plays";
import type { PublicPerformances, PublicShowLabel } from "./work-types";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PERFORMANCES_PER_PAGE = 200;

export function showLabelOf(row: ShowLabelRow): PublicShowLabel {
  return {
    id: row.id,
    slug: row.slug,
    date: {
      dateYear: row.dateYear,
      dateMonth: row.dateMonth,
      dateDay: row.dateDay,
      dateEndYear: row.dateEndYear,
      dateEndMonth: row.dateEndMonth,
      dateEndDay: row.dateEndDay,
      dateAsWritten: row.dateAsWritten,
      dateCertainty: row.dateCertainty,
    },
    placeName: publicName(row.placeName),
    placeCertainty: row.placeCertainty,
  };
}

/**
 * Every time the work was played, by the counting rules (item 80): one row per show, in date order,
 * with the song before and after and the gap since the time before (A3.3). Five queries, whatever
 * the number of shows. The neighbours are read for the rows of the asked page only.
 */
export async function getPublicWorkPerformances(workId: number, page = 1, db: PrismaClient = getPrisma()): Promise<PublicPerformances> {
  const plays = await loadWorkPlays(db, workId);
  const [labelRows, order] = await Promise.all([loadShowLabels(db, plays.map((play) => play.showId)), loadCountedShowOrder(db)]);
  const labels = new Map(labelRows.map((row) => [row.id, showLabelOf(row)]));
  const position = new Map(order.map((id, i) => [id, i]));
  const dated = plays
    .flatMap((play) => {
      const show = labels.get(play.showId);
      return show ? [{ ...play, show }] : [];
    })
    .sort((a, b) => (position.get(a.showId) ?? 0) - (position.get(b.showId) ?? 0) || compareShowLabels(a.show, b.show));
  const pages = Math.max(1, Math.ceil(dated.length / PERFORMANCES_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  const shown = dated.slice((current - 1) * PERFORMANCES_PER_PAGE, current * PERFORMANCES_PER_PAGE);
  const gaps = gapsOf(order, dated.map((play) => play.showId));
  const segments = shown.length > 0 ? await loadShowSegments(db, shown.map((play) => play.showId)) : [];
  const sides = neighboursOf(segments, shown.map((play) => ({ ...play, workId })));
  return {
    total: dated.length,
    first: dated[0]?.show ?? null,
    last: dated[dated.length - 1]?.show ?? null,
    rows: shown.map((play) => ({
      show: play.show,
      segmentId: play.segmentId,
      before: sides.get(play.segmentId)?.before ?? null,
      after: sides.get(play.segmentId)?.after ?? null,
      gap: gaps.get(play.showId) ?? null,
    })),
    page: current,
    pages,
  };
}
