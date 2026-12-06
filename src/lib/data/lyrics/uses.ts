import type { Prisma } from "@/generated/prisma/client";
import { rowFactsOf, rowLine, type RowFacts } from "../labels/row-line.ts";
import { shortDate } from "../wording/dates.ts";

/**
 * HSA-368: which setlist rows (segments) use a lyric record, in show order. A passage is used by
 * a row through a portion entry, a rendition, a singer's scope or a motif's appearance; a variant
 * by a row that ticks it; a version by a row that takes its words or its tune from it; a
 * rendition by its own row. Rows are named by `rowLine`, the labeller of the save's refusals.
 * Relative imports only: the save rules (rule 32) run it under Node too.
 */

type Db = Prisma.TransactionClient;

/** The lyric records whose uses can be read. */
export const LYRIC_USE_TYPES = ["Passage", "Variant", "Version", "Rendition"] as const;
export type LyricUseType = (typeof LYRIC_USE_TYPES)[number];

/** The records by which a row uses a passage (rule 32, item 79). Places and variant passages are not rows. */
export const ROW_USES: readonly string[] = ["PortionEntry", "Rendition", "VocalEntry", "Appearance"];

/** One record by which a row uses a lyric record: "PortionEntry 12". */
export interface UseLink {
  type: string;
  id: number;
}

/** One setlist row, as the agent reads it: show date, band, set and row. */
export interface AgentRow {
  segmentId: number;
  showId: number;
  /** The show's date as a row line gives it: "1981-03-14". */
  date: string;
  band: string | null;
  set: number;
  row: number;
  song: string | null;
  /** "1981-03-14 · Test Band · set 1, row 2". */
  line: string;
}

/** One row that uses a lyric record, with the records by which it uses it. */
export interface LyricUse extends AgentRow {
  through: UseLink[];
}

/** A row's facts as the agent reads them. */
export function agentRow(facts: RowFacts): AgentRow {
  return { segmentId: facts.segmentId, showId: facts.show.id, date: shortDate(facts.show), band: facts.band, set: facts.setPosition, row: facts.row, song: facts.song, line: rowLine(facts, "place") };
}

/** One use of a passage: the passage, the row and the record that links them. */
export interface PassageUse {
  passageId: number;
  segmentId: number;
  link: UseLink;
}

/** Every use of the passages by a row (`ROW_USES`). Four queries, whatever the number of passages. */
export async function passageUses(db: Db, passageIds: readonly number[]): Promise<PassageUse[]> {
  if (passageIds.length === 0) return [];
  const where = { passageId: { in: [...passageIds] } };
  const select = { id: true, passageId: true, segmentId: true } as const;
  const [portion, renditions, vocals, appearances] = [
    await db.portionEntry.findMany({ where, select, orderBy: { id: "asc" } }),
    await db.rendition.findMany({ where, select, orderBy: { id: "asc" } }),
    await db.vocalEntry.findMany({ where, select, orderBy: { id: "asc" } }),
    await db.appearance.findMany({ where, select, orderBy: { id: "asc" } }),
  ];
  const tagged = (type: string, rows: Array<{ id: number; passageId: number | null; segmentId: number }>) =>
    rows.flatMap((row) => (row.passageId === null ? [] : [{ passageId: row.passageId, segmentId: row.segmentId, link: { type, id: row.id } }]));
  return [...tagged("PortionEntry", portion), ...tagged("Rendition", renditions), ...tagged("VocalEntry", vocals), ...tagged("Appearance", appearances)];
}

/** The records by which rows use one lyric record: each row's segment and the linking record. */
async function linksOf(db: Db, type: LyricUseType, id: number): Promise<Array<{ segmentId: number; link: UseLink }>> {
  switch (type) {
    case "Passage":
      return passageUses(db, [id]);
    case "Variant": {
      const ticks = await db.segmentVariant.findMany({ where: { variantId: id }, select: { id: true, segmentId: true }, orderBy: { id: "asc" } });
      return ticks.map((tick) => ({ segmentId: tick.segmentId, link: { type: "SegmentVariant", id: tick.id } }));
    }
    case "Version": {
      const rows = await db.segment.findMany({ where: { OR: [{ wordsVersionId: id }, { tuneVersionId: id }] }, select: { id: true, wordsVersionId: true, tuneVersionId: true }, orderBy: { id: "asc" } });
      // A row whose words and tune both come from this version links it twice: one link for each column.
      return rows.flatMap((row) => [
        ...(row.wordsVersionId === id ? [{ segmentId: row.id, link: { type: "Segment.wordsVersionId", id: row.id } }] : []),
        ...(row.tuneVersionId === id ? [{ segmentId: row.id, link: { type: "Segment.tuneVersionId", id: row.id } }] : []),
      ]);
    }
    case "Rendition": {
      const rendition = await db.rendition.findUnique({ where: { id }, select: { segmentId: true } });
      return rendition ? [{ segmentId: rendition.segmentId, link: { type: "Rendition", id } }] : [];
    }
  }
}

/** Group links by row and name each row, in show order (`compareRows`). Two queries. */
export async function usesByRow(db: Db, links: ReadonlyArray<{ segmentId: number; link: UseLink }>): Promise<LyricUse[]> {
  const bySegment = new Map<number, UseLink[]>();
  for (const { segmentId, link } of links) bySegment.set(segmentId, [...(bySegment.get(segmentId) ?? []), link]);
  return (await rowFactsOf(db, [...bySegment.keys()])).map((facts) => ({ ...agentRow(facts), through: bySegment.get(facts.segmentId) ?? [] }));
}

/** Whether the record exists, on its own type's table: a wrong ID must not read as "no row uses it". */
async function lyricRecordExists(db: Db, type: LyricUseType, id: number): Promise<boolean> {
  const query = { where: { id }, select: { id: true } } as const;
  switch (type) {
    case "Passage":
      return (await db.passage.findUnique(query)) !== null;
    case "Variant":
      return (await db.variant.findUnique(query)) !== null;
    case "Version":
      return (await db.version.findUnique(query)) !== null;
    case "Rendition":
      return (await db.rendition.findUnique(query)) !== null;
  }
}

/**
 * The rows that use a passage, a variant, a version or a rendition, in show order, each with the
 * records by which it uses it; null when no record of that type has the ID. At most seven queries.
 */
export async function lyricUses(type: LyricUseType, id: number, db: Db): Promise<LyricUse[] | null> {
  if (!(await lyricRecordExists(db, type, id))) return null;
  return usesByRow(db, await linksOf(db, type, id));
}
