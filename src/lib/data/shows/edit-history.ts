import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { authorMatches, changeAuthor, type AuthorFilter, type ChangeAuthor } from "@/lib/changes/authors";
import { modelInfo } from "@/lib/content-access";
import { changeLine } from "@/lib/data/records/change-lines";
import { getPrisma } from "@/lib/db";
import { JOIN } from "./review-queries";

/**
 * The History tab of the show editor (HSA-357): every saved change to a show and its records, newest
 * first. The records are the show, its sets, rows, bill entries, lineup entries, singer entries and
 * recordings (HSA-360), with what hangs from them: page text and public mark, notes, mentions,
 * citations, outside IDs, a lineup entry's instruments, a row's passages and variants.
 *
 * A change is found by the record it changed (the show, a record's `entities` row, a note) or by
 * the record its stored state points at (a set's show, a row's set, a citation's record). So a
 * record that was deleted still shows its changes: its stored state names its parent. A record
 * whose parent was deleted in an earlier change is not found.
 *
 * Five queries, whatever the number of records or changes: the show's records, their notes and
 * mentions (together), the changeset items, and the changesets.
 */

/** The changes the tab shows at a time. */
export const HISTORY_PAGE = 20;

/** One saved change, as the History tab lists it. */
export interface HistoryEntry {
  changesetId: number;
  /** The day it was applied, `1978-05-23`. */
  when: string;
  summary: string;
  author: ChangeAuthor;
  /** The maker's email, to name another admin. */
  email: string | null;
  /** True while the change stands: it can be undone. */
  applied: boolean;
  /** The change that undid this one, or null. */
  undoneBy: number | null;
  /** The change this one undoes, or null. */
  undoes: number | null;
}

export interface HistoryQuery {
  who: AuthorFilter;
  /** Only the changes to this record and what hangs from it; null for the whole show. */
  recordId: number | null;
  /** The number of entries the tab already shows. */
  offset: number;
  limit?: number;
}

export interface HistoryPage {
  entries: HistoryEntry[];
  /** The number of changes under the filters. */
  total: number;
}

const table = (type: string) => modelInfo(type).table;

/** Tables whose record is its own owner: a change to it is a change to that record. */
const OWN = ["Show", "Set", "Segment", "BillEntry", "LineupEntry", "VocalEntry", "Recording"];
/** Tables whose record hangs from another: the field of its stored state that names the owner. */
const HANGS_FROM: Record<string, string> = {
  Reference: "fromId",
  Citation: "entityId",
  NoteAttachment: "entityId",
  ExternalId: "entityId",
  LineupInstrument: "lineupEntryId",
  PortionEntry: "segmentId",
  SegmentVariant: "segmentId",
  Rendition: "segmentId",
  Appearance: "segmentId",
};

/** The show's records by kind, as entity IDs. */
async function showRecords(db: PrismaClient, showId: number) {
  const ids = { select: { id: true } } as const;
  const show = await db.show.findUnique({
    ...JOIN,
    where: { id: showId },
    select: { id: true, bill: ids, lineup: ids, recordings: ids, sets: { select: { id: true, lineup: ids, segments: { select: { id: true, lineup: ids, vocals: ids } } } } },
  });
  if (!show) return null;
  const recordings = show.recordings.map((row) => row.id);
  const segments = show.sets.flatMap((set) => set.segments);
  const sets = show.sets.map((set) => set.id);
  const lineup = [...show.lineup, ...show.sets.flatMap((set) => set.lineup), ...segments.flatMap((segment) => segment.lineup)].map((row) => row.id);
  const bill = show.bill.map((row) => row.id);
  const vocals = segments.flatMap((segment) => segment.vocals.map((row) => row.id));
  const segmentIds = segments.map((segment) => segment.id);
  return { sets, segments: segmentIds, lineup, all: [showId, ...sets, ...segmentIds, ...bill, ...lineup, ...vocals, ...recordings] };
}

type Records = NonNullable<Awaited<ReturnType<typeof showRecords>>>;

/** The condition for the items of the table whose record has one of `ids`. One condition per table. */
const byId = (type: string, ids: number[]): Prisma.Sql[] => (ids.length === 0 ? [] : [Prisma.sql`("tableName" = ${table(type)} AND "recordId" = ANY(${ids}::int[]))`]);

/** The condition for the items of the table whose stored state (after, else before) has `field` equal to one of `ids`. */
const pointsAt = (type: string, field: string, ids: number[]): Prisma.Sql[] =>
  ids.length === 0 ? [] : [Prisma.sql`("tableName" = ${table(type)} AND (COALESCE(NULLIF("after", 'null'::jsonb), "before")->>${field})::int = ANY(${ids}::int[]))`];

interface ItemRow {
  changesetId: number;
  tableName: string;
  recordId: number;
  before: Prisma.JsonValue | null;
  after: Prisma.JsonValue | null;
}

/** Every item of a standing or undone change to the show's records: one query, whatever the number of records. */
async function readItems(db: PrismaClient, showId: number, records: Records, refIds: number[], noteIds: number[]): Promise<ItemRow[]> {
  const { all, sets, segments, lineup } = records;
  const conditions = [
    ...byId("Show", [showId]),
    ...byId("Entity", [...all, ...refIds]),
    ...byId("Note", noteIds),
    ...["Set", "BillEntry", "LineupEntry", "Recording"].flatMap((type) => pointsAt(type, "showId", [showId])),
    ...["Segment", "LineupEntry"].flatMap((type) => pointsAt(type, "setId", sets)),
    ...["VocalEntry", "LineupEntry", "PortionEntry", "SegmentVariant", "Rendition", "Appearance"].flatMap((type) => pointsAt(type, "segmentId", segments)),
    ...pointsAt("Reference", "fromId", all),
    ...pointsAt("Citation", "entityId", [...all, ...refIds]),
    ...pointsAt("NoteAttachment", "entityId", all),
    ...pointsAt("ExternalId", "entityId", all),
    ...pointsAt("LineupInstrument", "lineupEntryId", lineup),
  ];
  return db.$queryRaw<ItemRow[]>(Prisma.sql`
    SELECT i."changesetId", i."tableName", i."recordId", i."before", i."after"
    FROM "changeset_items" i
    JOIN "changesets" c ON c."id" = i."changesetId"
    WHERE c."status" IN ('APPLIED', 'UNDONE') AND (${Prisma.join(conditions, " OR ")})
  `);
}

type Item = ItemRow;

const fieldOf = (item: Item, field: string): number | null => {
  const state = (item.after ?? item.before) as Record<string, unknown> | null;
  const value = state?.[field];
  return typeof value === "number" ? value : null;
};

/**
 * The changesets that changed `recordId` or what hangs from it. A mention's own record (its page
 * text, its citations) hangs from the record the mention is on; a note from every record it is
 * attached to.
 */
function changesOfRecord(items: Item[], recordId: number, references: Array<{ id: number; fromId: number }>, attachments: Array<{ noteId: number; entityId: number }>): Set<number> {
  const typeOf = new Map(Object.keys(HANGS_FROM).concat(OWN, ["Entity", "Note"]).map((type) => [table(type), type]));
  const refOwner = new Map(references.map((row) => [row.id, row.fromId]));
  const noteOwners = new Map<number, Set<number>>();
  const attach = (noteId: number, entityId: number) => noteOwners.set(noteId, (noteOwners.get(noteId) ?? new Set()).add(entityId));
  for (const row of attachments) attach(row.noteId, row.entityId);
  for (const item of items) {
    const type = typeOf.get(item.tableName);
    const owner = type ? fieldOf(item, HANGS_FROM[type] ?? "") : null;
    if (type === "Reference" && owner !== null) refOwner.set(item.recordId, owner);
    const noteId = fieldOf(item, "noteId");
    if (type === "NoteAttachment" && owner !== null && noteId !== null) attach(noteId, owner);
  }
  const up = (id: number) => refOwner.get(id) ?? id;
  const owners = (item: Item): number[] => {
    const type = typeOf.get(item.tableName) ?? "";
    if (type === "Note") return [...(noteOwners.get(item.recordId) ?? [])];
    if (type in HANGS_FROM) return [up(fieldOf(item, HANGS_FROM[type]) ?? 0)];
    return [type === "Entity" ? up(item.recordId) : item.recordId];
  };
  return new Set(items.filter((item) => owners(item).includes(recordId)).map((item) => item.changesetId));
}

/** The changesets in order, newest first, as entries. */
async function readEntries(db: PrismaClient, ids: number[], viewerId: string): Promise<HistoryEntry[]> {
  if (ids.length === 0) return [];
  const rows = await db.changeset.findMany({
    where: { id: { in: ids } },
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    select: { id: true, summary: true, appliedAt: true, status: true, undoesId: true, path: true, userId: true, user: { select: { email: true, role: true } } },
  });
  const undoneBy = new Map(rows.filter((row) => row.undoesId !== null).map((row) => [row.undoesId as number, row.id]));
  return rows.map((row) => ({
    ...changeLine(row),
    author: changeAuthor({ path: row.path, userId: row.userId, role: row.user.role, email: row.user.email }, viewerId),
    email: row.user.email,
    applied: row.status === "APPLIED",
    undoneBy: row.status === "UNDONE" ? (undoneBy.get(row.id) ?? null) : null,
    undoes: row.undoesId,
  }));
}

/**
 * One page of the show's history under the filters: by who made the change, and to one record.
 * Null when the show does not exist. `viewerId` is the signed-in admin, for "you".
 */
export async function showHistory(showId: number, viewerId: string, query: HistoryQuery, db: PrismaClient = getPrisma()): Promise<HistoryPage | null> {
  const records = await showRecords(db, showId);
  if (!records) return null;
  const [attachments, references] = await Promise.all([
    db.noteAttachment.findMany({ where: { entityId: { in: records.all } }, select: { noteId: true, entityId: true } }),
    db.reference.findMany({ where: { fromId: { in: records.all } }, select: { id: true, fromId: true } }),
  ]);
  const noteIds = [...new Set(attachments.map((row) => row.noteId))];
  const items = await readItems(db, showId, records, references.map((row) => row.id), noteIds);
  const all = [...new Set(items.map((item) => item.changesetId))];
  const kept = query.recordId === null ? new Set(all) : changesOfRecord(items, query.recordId, references, attachments);
  // Every change is read, so an undone change names its undo even when a filter hides the undo.
  const entries = (await readEntries(db, all, viewerId)).filter((entry) => kept.has(entry.changesetId) && authorMatches(entry.author, query.who));
  const limit = query.limit ?? HISTORY_PAGE;
  return { entries: entries.slice(query.offset, query.offset + limit), total: entries.length };
}
