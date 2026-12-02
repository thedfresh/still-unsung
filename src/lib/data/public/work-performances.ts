import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { songPerformances, songsInOrder, type SongPerformance } from "@/lib/data/counting";
import { neighboursOf } from "@/lib/works/neighbours";
import { publicName } from "@/lib/data/visibility";
import { datePartsOf } from "./selects";
import { loadNeighbourWorks, loadShowLabels, type ShowLabelRow } from "./work-plays";
import type { PublicPerformance, PublicPerformances, PublicShowLabel } from "./work-types";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PERFORMANCES_PER_PAGE = 200;

export function showLabelOf(row: ShowLabelRow): PublicShowLabel {
  return {
    id: row.id,
    slug: row.slug,
    date: datePartsOf(row),
    timeLabel: row.timeLabel,
    placeName: publicName(row.placeName),
    placeCertainty: row.placeCertainty,
  };
}

/**
 * The song page's list (A3.3; user, 2026-12-01), from the counting module's `songPerformances`:
 * by default every counted play, one row per show in the show order, with its gap.
 * `withFragments` adds the shows with only a fragment, tease or quote, in their place, with no
 * gap. The summary's count, debut and "first heard" are the same whatever the list shows. Five
 * queries, whatever the number of shows. The songs on each side are read for the asked page only.
 */
export async function getPublicWorkPerformances(
  workId: number,
  page = 1,
  db: PrismaClient = getPrisma(),
  withFragments = false,
): Promise<PublicPerformances> {
  // Every hearing, once: the debut and "first heard" need it whatever the list shows.
  const heard = await songPerformances(db, workId, true);
  const plays = heard.filter((row) => row.kind === "played");
  const listed = withFragments ? heard : plays;
  const firstHeard = heard.find((row) => row.firstHeard && row.kind === "fragment") ?? null;
  const debut = plays.find((row) => row.debut) ?? null;
  const last = plays.at(-1) ?? null;

  const pages = Math.max(1, Math.ceil(listed.length / PERFORMANCES_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  const shown = listed.slice((current - 1) * PERFORMANCES_PER_PAGE, current * PERFORMANCES_PER_PAGE);
  const named = [...shown, ...[debut, last, firstHeard].flatMap((row) => (row ? [row] : []))];
  const shownIds = shown.map((row) => row.showId);
  const targets = shown.flatMap((row) => (row.segmentId === null ? [] : [row.segmentId]));
  const [labelRows, order] = await Promise.all([
    loadShowLabels(db, [...new Set(named.map((row) => row.showId))]),
    songsInOrder(db, shownIds, targets),
  ]);
  const works = new Map((await loadNeighbourWorks(db, [...new Set(order.flatMap((row) => (row.workId === null ? [] : [row.workId])))])).map((w) => [w.id, w]));
  const labels = new Map(labelRows.map((row) => [row.id, showLabelOf(row)]));
  const sides = neighboursOf(order, works, shown.flatMap((row) => (row.segmentId === null ? [] : [{ showId: row.showId, segmentId: row.segmentId, workId }])));
  const workOfSegment = new Map(order.map((row) => [row.id, row.workId]));
  const labelOf = (row: SongPerformance | null) => (row ? (labels.get(row.showId) ?? null) : null);

  return {
    total: plays.length,
    first: labelOf(debut),
    last: labelOf(last),
    firstHeard: labelOf(firstHeard),
    withFragments,
    rows: shown.flatMap((row): PublicPerformance[] => {
      const show = labels.get(row.showId);
      if (!show) return [];
      const side = row.segmentId === null ? undefined : sides.get(row.segmentId);
      // A row that is not a play is a quote when its segment is of another work.
      const quoted = row.segmentId !== null && workOfSegment.get(row.segmentId) !== workId;
      return [
        {
          show,
          kind: row.kind === "played" ? "played" : quoted ? "quote" : "fragment",
          segmentId: row.segmentId,
          before: side?.before ?? null,
          after: side?.after ?? null,
          gap: row.gap,
          debut: row.debut,
        },
      ];
    }),
    page: current,
    pages,
  };
}
