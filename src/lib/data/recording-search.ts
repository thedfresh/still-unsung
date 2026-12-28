import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { compareShows, SHOW_ORDER_SELECT, showsInYearWhere, UNDATED_SHOWS_WHERE } from "@/lib/data/order";
import { certaintyNote, isoDateText } from "@/lib/data/wording/dates";
import { recordingRef } from "@/lib/data/wording/review";
import { dateTextOf, spanOfColumns } from "@/lib/partial-date";
import { ARCHIVE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import { dateMatchRank, isUndatedQuery, RECORDING_LIMIT, showDateQuery, showIsOnDate, type RecordingChoice } from "@/lib/recordings/show-date-query";

export type { RecordingChoice };

/**
 * Find a recording by the date of its show, for a cite form off the show editor (HSA-454). The
 * text is a date: `1978`, `1978-05` or `1978-05-23` (`showDateQuery`), or the word `undated` for
 * shows with no stored year. A show is on the date when its whole extent holds a day of it
 * (`showIsOnDate`): a show of only a year is on each day of that year, and a multi-day show is on
 * each of its days. A recording is read as "SBD recording #12 of 1978-05-23", with the show's
 * date marked when it is not certain. Shows dated as finely as the search come first
 * (`dateMatchRank`), then the one show order of their shows, then the recording ID; the first
 * `RECORDING_LIMIT` are returned.
 */

/** The recordings of the shows on that date. The caller has checked the sign-in. */
export async function searchRecordings(text: string, db: PrismaClient = getPrisma()): Promise<RecordingChoice[]> {
  const undated = isUndatedQuery(text);
  const date = showDateQuery(text);
  if (!undated && !date) return [];
  const rows = await db.recording.findMany({
    where: { show: undated ? UNDATED_SHOWS_WHERE : showsInYearWhere(date!.year) },
    select: {
      id: true,
      recordingType: { select: { name: true } },
      show: { select: { ...SHOW_ORDER_SELECT, dateEndYear: true, dateEndMonth: true, dateEndDay: true, dateCertainty: true } },
    },
  });
  return rows
    .filter((row) => undated || showIsOnDate(row.show, date!))
    .sort((a, b) => (undated ? 0 : dateMatchRank(a.show, date!) - dateMatchRank(b.show, date!)) || compareShows(a.show, b.show) || a.id - b.id)
    .slice(0, RECORDING_LIMIT)
    .map((row) => {
      const when = dateTextOf(spanOfColumns(row.show));
      return { id: row.id, label: `${recordingRef(row.recordingType?.name ?? null, row.id)} of ${when === "" ? "an undated show" : when}${certaintyNote(row.show.dateCertainty)}` };
    });
}

/**
 * How a guide's Listen block names this recording (`parseListen`): the date link of its show and
 * its archive item. Null when the show has no year or the recording is not on the archive: the
 * block could not play it.
 */
export async function listenChoice(recordingId: number, db: PrismaClient = getPrisma()): Promise<{ show: string; item: string } | null> {
  const row = await db.recording.findUnique({
    where: { id: recordingId },
    select: {
      show: { select: { dateYear: true, dateMonth: true, dateDay: true, timeLabel: true } },
      entity: { select: { externalIds: { where: { isActive: true, linkSystem: { name: ARCHIVE_LINK_SYSTEM } }, orderBy: { id: "asc" }, take: 1, select: { value: true } } } },
    },
  });
  const date = row ? isoDateText(row.show) : null;
  const item = row?.entity.externalIds[0]?.value;
  if (!row || !date || !item) return null;
  const label = row.show.timeLabel?.trim().toLowerCase();
  return { show: label === "early" || label === "late" ? `${date} ${label}` : date, item };
}
