import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { compareShows, SHOW_ORDER_SELECT, showsOnDateWhere } from "@/lib/data/order";
import { recordingRef } from "@/lib/data/wording/review";
import { dateTextOf, spanOfColumns } from "@/lib/partial-date";
import { showDateQuery, type RecordingChoice } from "@/lib/recordings/show-date-query";

export type { RecordingChoice };

/**
 * Find a recording by the date of its show, for a cite form off the show editor (HSA-454). The
 * text is a date: `1978`, `1978-05` or `1978-05-23` (`showDateQuery`). A recording is read as
 * "SBD recording #12 of 1978-05-23", so two recordings of one show differ by type and ID. The
 * recordings come in the one show order of their shows, then by ID.
 */

/** The most recordings one search returns. */
const LIMIT = 15;

/** The recordings of the shows on that date, the first `LIMIT`. The caller has checked the sign-in. */
export async function searchRecordings(text: string, db: PrismaClient = getPrisma()): Promise<RecordingChoice[]> {
  const date = showDateQuery(text);
  if (!date) return [];
  const rows = await db.recording.findMany({
    where: { show: showsOnDateWhere(date) },
    select: { id: true, recordingType: { select: { name: true } }, show: { select: { ...SHOW_ORDER_SELECT, dateEndYear: true, dateEndMonth: true, dateEndDay: true } } },
  });
  return rows
    .sort((a, b) => compareShows(a.show, b.show) || a.id - b.id)
    .slice(0, LIMIT)
    .map((row) => ({ id: row.id, label: `${recordingRef(row.recordingType?.name ?? null, row.id)} of ${dateTextOf(spanOfColumns(row.show))}` }));
}
