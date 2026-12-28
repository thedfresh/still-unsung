import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { getShowLines } from "@/lib/data/public/cards";
import type { PublicShowLine } from "@/lib/data/public/card-types";
import { albumsNamed, type AlbumListening } from "@/lib/data/sources/listening";
import { visibleWhere } from "@/lib/data/visibility";
import { albumTitleOf, type Guide, type ListenBlock } from "@/lib/guide-pages/blocks";
import { ARCHIVE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import { showDateQuery, showIsOnDate } from "@/lib/recordings/show-date-query";
import type { DateRangeParts } from "@/lib/people/appearances";
import { DATE_PARTS, JOIN } from "./selects";

/** The recording a Listen block names: its show, its type and the archive item it plays. */
export interface GuideRecording {
  show: PublicShowLine;
  type: string | null;
  item: string;
}

/** What the blocks of a guide name, read from public records only. */
export interface GuideFacts {
  recordings: Map<ListenBlock, GuideRecording>;
  albums: Map<string, AlbumListening>;
}

const EARLY_OR_LATE = /\s+(early|late)$/i;

/** True when the written date ("1978-05-27 late", "1973-04") names the show: its day, month or year, and its label. */
function namesShow(written: string, show: DateRangeParts & { timeLabel: string | null }): boolean {
  const label = EARLY_OR_LATE.exec(written)?.[1].toLowerCase();
  const date = showDateQuery(written.replace(EARLY_OR_LATE, ""));
  return date !== null && showIsOnDate(show, date) && (label === undefined || show.timeLabel?.trim().toLowerCase() === label);
}

/**
 * The records behind a guide's blocks. A recording is found by its archive item and the date of
 * its show: one item can hold the early and the late show. A private or missing recording, show
 * or album is not in the answer. A fixed number of queries, whatever the number of blocks.
 */
export async function getGuideFacts(guide: Guide, db: PrismaClient = getPrisma()): Promise<GuideFacts> {
  const blocks = guide.chapters.flatMap((chapter) => chapter.units.flatMap((unit) => unit.listen)).filter((block) => block.show && block.item);
  const titles = guide.chapters.flatMap((chapter) => chapter.deeper.flatMap((line) => (line.kind === "album" ? (albumTitleOf(line) ?? []) : [])));
  const [rows, albums] = await Promise.all([
    blocks.length === 0
      ? []
      : db.recording.findMany({
          ...JOIN,
          where: {
            ...visibleWhere("recording"),
            entity: { externalIds: { some: { isActive: true, linkSystem: { name: ARCHIVE_LINK_SYSTEM }, value: { in: blocks.map((block) => block.item!) } } } },
          },
          orderBy: { id: "asc" },
          select: {
            showId: true,
            show: { select: { ...DATE_PARTS, timeLabel: true } },
            recordingType: { select: { name: true } },
            entity: { select: { externalIds: { where: { isActive: true, linkSystem: { name: ARCHIVE_LINK_SYSTEM } }, select: { value: true } } } },
          },
        }),
    albumsNamed(titles, db),
  ]);
  const found = blocks.flatMap((block) => {
    const row = rows.find((one) => one.entity.externalIds.some((id) => id.value === block.item) && namesShow(block.show!.target, one.show));
    return row ? [{ block, row }] : [];
  });
  const lines = new Map((await getShowLines([...new Set(found.map(({ row }) => row.showId))].map((showId) => ({ showId })), db)).map((line) => [line.id, line]));
  const recordings = new Map<ListenBlock, GuideRecording>();
  for (const { block, row } of found) {
    const show = lines.get(row.showId);
    if (show) recordings.set(block, { show, type: row.recordingType?.name ?? null, item: block.item! });
  }
  return { recordings, albums };
}
