import type { PrismaClient } from "@/generated/prisma/client";
import { chosenPlaceName } from "@/lib/data/labels";
import { LATEST_PLACE_NAME } from "@/lib/data/shows/review-queries";
import { compareShows, SHOW_ORDER_SELECT } from "@/lib/data/order";
import { shortDate, timeLetter } from "@/lib/data/wording";
import { adminHref } from "@/lib/record-links";
import type { RoleRow } from "@/lib/people/role-groups";

/**
 * The rows of the role groups (HSA-536): a show as its date and place, and any record that names
 * a person or a band as its name and kind. Each read is one query, whatever the count.
 */

const SHOW_ROW_SELECT = {
  ...SHOW_ORDER_SELECT,
  dateAsWritten: true,
  timeLabel: true,
  placeNameId: true,
  placeName: { select: { name: true } },
  place: { select: LATEST_PLACE_NAME },
} as const;

/** A show in a row: "1978-03-17 E" and the name it uses for its place. */
export interface ShowLine {
  id: number;
  date: string;
  place: string;
}

/** The shows, by ID, each with its date and place, sorted in the one show order (private shows too). One query. */
export async function showLines(db: PrismaClient, ids: Iterable<number>): Promise<ShowLine[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await db.show.findMany({ where: { id: { in: unique } }, select: SHOW_ROW_SELECT });
  return rows.sort(compareShows).map((show) => {
    const letter = timeLetter(show.timeLabel);
    return { id: show.id, date: letter ? `${shortDate(show)} ${letter}` : shortDate(show), place: chosenPlaceName(show) ?? "Place not known" };
  });
}

/** One row per show, oldest first: the date, the place, a link to the show, and its tag when its group's count leaves it out. */
export function showRows(lines: readonly ShowLine[], key = "show", tags: ReadonlyMap<number, NonNullable<RoleRow["tag"]>> = new Map()): RoleRow[] {
  return lines.map((line) => {
    const tag = tags.get(line.id);
    return { key: `${key}-${line.id}`, label: line.date, detail: line.place, href: adminHref("Show", line.id), ...(tag ? { tag } : {}) };
  });
}

/** The word for a record's kind in a row: "Song", "Show", "Segment". */
const KIND_WORDS: Record<string, { word: string; type?: string }> = {
  SHOW: { word: "Show", type: "Show" },
  WORK: { word: "Song", type: "Work" },
  PERSON: { word: "Person", type: "Person" },
  BAND: { word: "Band", type: "Band" },
  PLACE: { word: "Place", type: "Place" },
  SOURCE: { word: "Source", type: "Source" },
};

const kindWord = (kind: string) => KIND_WORDS[kind]?.word ?? `${kind.charAt(0)}${kind.slice(1).toLowerCase().replaceAll("_", " ")}`;

/**
 * The records, by their `entities` ID, each as a row: its name and kind, and a link to its admin
 * page when its kind has one. A part of a record (a segment, a credit) reads as its kind alone. One query.
 */
export async function entityRows(db: PrismaClient, ids: Iterable<number>, key: string): Promise<Map<number, RoleRow>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db.entity.findMany({
    where: { id: { in: unique } },
    select: {
      id: true,
      kind: true,
      show: { select: SHOW_ROW_SELECT },
      work: { select: { title: true } },
      person: { select: { name: true } },
      band: { select: { name: true } },
      place: { select: LATEST_PLACE_NAME },
      source: { select: { title: true, key: true } },
    },
  });
  return new Map(
    rows.map((row) => {
      const show = row.show ? `${shortDate(row.show)}, ${chosenPlaceName(row.show) ?? "place not known"}` : null;
      const name = show ?? row.work?.title ?? row.person?.name ?? row.band?.name ?? row.place?.names[0]?.name ?? row.source?.title ?? row.source?.key ?? `A ${kindWord(row.kind).toLowerCase()}`;
      const type = KIND_WORDS[row.kind]?.type;
      return [row.id, { key: `${key}-${row.id}`, label: name, detail: kindWord(row.kind), href: type ? adminHref(type, row.id) : null }] as const;
    }),
  );
}
