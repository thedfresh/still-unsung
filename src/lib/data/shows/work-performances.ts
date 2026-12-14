import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { stepHref } from "@/lib/admin-index";
import { bandStripeClass } from "@/lib/band-theme";
import { segmentLabel } from "@/lib/changes/labels";
import { chosenPlaceName } from "@/lib/data/labels";
import { segmentOrderBy } from "@/lib/data/order";
import { placeStates, type PassageState } from "@/lib/data/progress/rules";
import { shortDate, timeLetter } from "@/lib/data/wording";
import { ADMIN_SHOW_NAME_SELECT, JOIN } from "./review-queries";
import { SHOWS_PER_PAGE, showIndexIds } from "./list";

/**
 * One performance of a song in the admin (HSA-503, HSA-535): one segment of the work, with its
 * show's date and place, its band, the row its segue runs into, and the state of each passage of
 * its words version.
 */
export interface WorkPerformance {
  segmentId: number;
  showId: number;
  /** "1978-03-17 E": the show's date, with E or L for an early or late show. */
  date: string;
  /** The name the show uses for its place; empty when it has none. */
  place: string;
  band: string | null;
  /** The band's colour classes (`bandStripeClass`). */
  stripe: string;
  /** The title of the row this one runs into, when its segue is on; else null. */
  runsInto: string | null;
  /** The state of each place of the segment's words version, in order (`placeStates`); null when it names no words version. */
  squares: PassageState[] | null;
  /** The show, opened from the Shows index filtered by the work, at this row. */
  showHref: string;
}

/** The work's segments at the shows, in setlist order, with their portion and the places of their words version. One query. */
function workSegments(db: PrismaClient, workId: number, showIds: number[]) {
  return db.segment.findMany({
    where: { workId, set: { showId: { in: showIds } } },
    orderBy: segmentOrderBy(),
    select: {
      id: true,
      joinsNext: true,
      set: { select: { showId: true } },
      portion: { orderBy: { position: "asc" }, select: { passageId: true, notHeard: true } },
      wordsVersion: { select: { passages: { orderBy: { position: "asc" }, select: { passageId: true } } } },
    },
  });
}

/** Every segment of the shows whose row of the work runs into the next, in setlist order, as its label reads it. One query. */
function setlists(db: PrismaClient, showIds: number[]) {
  if (showIds.length === 0) return Promise.resolve([]);
  return db.segment.findMany({
    where: { set: { showId: { in: showIds } } },
    orderBy: segmentOrderBy(),
    select: { id: true, delivery: true, summary: true, set: { select: { showId: true } }, work: { select: { title: true } } },
  });
}

/** Rows by their show, each show's rows in the order they came. */
function byShow<T extends { set: { showId: number } }>(rows: readonly T[]): Map<number, T[]> {
  const out = new Map<number, T[]>();
  for (const row of rows) out.set(row.set.showId, [...(out.get(row.set.showId) ?? []), row]);
  return out;
}

/** The label of the row after each segment in its show's setlist, by the segment's ID. */
function nextLabels(rows: Awaited<ReturnType<typeof setlists>>): Map<number, string> {
  const out = new Map<number, string>();
  for (const list of byShow(rows).values()) {
    list.forEach((row, at) => {
      const next = list[at + 1];
      if (next) out.set(row.id, segmentLabel(next.work?.title ?? null, null, next));
    });
  }
  return out;
}

/** The show of one performance of the work: the segment's show, or null when the segment is not of the work. */
export async function performanceShowId(workId: number, segmentId: number, db: PrismaClient = getPrisma()): Promise<number | null> {
  const segment = await db.segment.findFirst({ where: { id: segmentId, workId }, select: { set: { select: { showId: true } } } });
  return segment?.set.showId ?? null;
}

/**
 * Every performance of the work, oldest show first, then in setlist order, as the admin sees them,
 * private shows too (HSA-503, HSA-535). The shows come in the order of the Shows index filtered by
 * the work (`showsWithWork`), so a show opened from a row steps, with ‹ ›, to the next show of the
 * song. A fixed number of queries, whatever the count: the show order, the shows, the work's
 * segments, and the setlists of the shows where a row of the work runs into the next.
 */
export async function workPerformances(workId: number, db: PrismaClient = getPrisma()): Promise<WorkPerformance[]> {
  const ids = await showIndexIds("", "oldest", { work: workId }, db);
  if (ids.length === 0) return [];
  const [shows, segments] = await Promise.all([
    db.show.findMany({
      ...JOIN,
      where: { id: { in: ids } },
      select: { id: true, ...ADMIN_SHOW_NAME_SELECT, timeLabel: true, band: { select: { name: true, slug: true, isHunterBand: true } } },
    }),
    workSegments(db, workId, ids),
  ]);
  const segues = [...new Set(segments.filter((segment) => segment.joinsNext === "RUNS_INTO").map((segment) => segment.set.showId))];
  const next = nextLabels(await setlists(db, segues));
  const showOf = new Map(shows.map((show) => [show.id, show]));
  const rowsOf = byShow(segments);
  const params = new URLSearchParams({ work: String(workId) });
  return ids.flatMap((showId, position) => {
    const show = showOf.get(showId);
    if (!show) return [];
    const letter = timeLetter(show.timeLabel);
    const base = stepHref(`/admin/shows/${showId}`, "/admin/shows", params, position, SHOWS_PER_PAGE);
    return (rowsOf.get(showId) ?? []).map((segment) => ({
      segmentId: segment.id,
      showId,
      date: letter ? `${shortDate(show)} ${letter}` : shortDate(show),
      place: chosenPlaceName(show) ?? "",
      band: show.band?.name ?? null,
      stripe: bandStripeClass(show.band),
      runsInto: segment.joinsNext === "RUNS_INTO" ? (next.get(segment.id) ?? null) : null,
      squares: segment.wordsVersion ? placeStates(segment.wordsVersion.passages, segment.portion) : null,
      showHref: `${base}${base.includes("?") ? "&" : "?"}row=seg-${segment.id}`,
    }));
  });
}
