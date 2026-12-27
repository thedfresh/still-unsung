import type { Prisma } from "@/generated/prisma/client";
import { pageCount, pageWithin } from "@/lib/lists/pages";
import { getPrisma } from "@/lib/db";
import { describeRecord, withType, type Row } from "@/lib/changes/labels";
import { typeOfTable as modelOfTable } from "@/lib/content-access";
import { buildReadout, renderReadout, type ItemDetail, type Readout } from "@/lib/changes/readout";
import { storedReadoutItem } from "@/lib/changes/readout-stored";
import { lookUpNames } from "@/lib/data/changes/earlier";
import { evidenceWords } from "@/lib/data/wording/evidence";
import { findShowLinks, type ShowLink } from "./show-links";

export interface ChangesetRow {
  id: number;
  path: string;
  status: string;
  /** The changeset this one undid, or null. */
  undoesId: number | null;
  isPublic: boolean;
  summary: string;
  createdAt: Date;
  appliedAt: Date | null;
  /** Who made the change. */
  userEmail: string | null;
  userRole: string;
  /** The evidence, in words. */
  evidence: string;
  /** The counts sentence, for example "Added 2 segments to 1 show." */
  counts: string;
  /** The readout: counts, unusual lines, and the records grouped by parent. */
  readout: string;
  /** The same readout as a structure, for the page to draw as cards. */
  readoutData: Readout;
  /** The shows this change touched, for the links to the show review page. */
  shows: ShowLink[];
  items: Array<{ position: number; tableName: string; label: string; recordId: number; action: string; before: Row | null; after: Row | null }>;
}

/** Whether a change is marked for the public list of recent changes: the changeset's own mark. */
export const isListed = (change: ChangesetRow): boolean => change.isPublic;

/** The fields a query needs to name a changeset's evidence in words. */
export const EVIDENCE_INCLUDE = { source: { select: { title: true } }, contributor: { select: { name: true } } } as const;

/** The evidence of a changeset, in words: the wording module's one phrasing. */
export const describeChangeEvidence = evidenceWords;

export const CHANGES_PAGE_SIZE = 50;

/** Bounds on the time a change was applied. Both ends are included. */
export interface AppliedRange {
  from?: Date;
  to?: Date;
}

const ROW_INCLUDE = {
  user: { select: { email: true, role: true } },
  ...EVIDENCE_INCLUDE,
  items: { orderBy: { position: "asc" } },
} as const;

type StoredChangeset = Prisma.ChangesetGetPayload<{ include: typeof ROW_INCLUDE }>;

/**
 * One page of applied changesets, newest first, with who made each one, their evidence, every
 * stored change and the readout of those changes (the same text as the preview). A page past
 * the end gives the last page; `page` is the page that this call returns. `range` keeps only the
 * changes applied inside it.
 */
export async function listChangesets(
  requestedPage = 1,
  pageSize = CHANGES_PAGE_SIZE,
  range: AppliedRange = {},
): Promise<{ changes: ChangesetRow[]; total: number; page: number }> {
  // Applied and undone changes: unapplied previews must not push the log off the page.
  const where = {
    status: { in: ["APPLIED", "UNDONE"] as Array<"APPLIED" | "UNDONE"> },
    ...(range.from || range.to ? { appliedAt: { gte: range.from, lte: range.to } } : {}),
  };
  const total = await getPrisma().changeset.count({ where });
  const page = pageWithin(requestedPage, pageCount(total, pageSize));
  const rows = await getPrisma().changeset.findMany({
    where,
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: ROW_INCLUDE,
  });
  return { changes: await withReadouts(rows), total, page };
}

/** The changesets with these IDs, in any state, in the order asked. An ID with no changeset is left out. */
export async function changesetsById(ids: number[]): Promise<ChangesetRow[]> {
  const rows = await getPrisma().changeset.findMany({ where: { id: { in: ids } }, include: ROW_INCLUDE });
  const found = new Map((await withReadouts(rows)).map((row) => [row.id, row]));
  return ids.flatMap((id) => found.get(id) ?? []);
}

/** Each stored changeset with its readout: the one mapping for the Changes page and the MCP tool. */
async function withReadouts(rows: StoredChangeset[]): Promise<ChangesetRow[]> {
  // An item stored before the apply step saved its names has only IDs. Look the names up for
  // the whole page at once: one query per type.
  const old = rows.flatMap((row) => row.items.filter((item) => !item.detail));
  const names = await lookUpNames(old.map((item) => ({ type: (modelOfTable(item.tableName) ?? item.tableName), recordId: item.recordId, before: item.before as Row | null, after: item.after as Row | null })));
  const namesOf = new Map(old.map((item, index) => [item, names[index]]));
  /**
   * The name the record had when it changed, stored at apply time. An older item gets the name
   * of the record as it is now, or a name made from its stored state.
   */
  const labelOf = (item: (typeof rows)[number]["items"][number]): string => {
    if (item.label) return item.label;
    const type = (modelOfTable(item.tableName) ?? item.tableName);
    const found = namesOf.get(item)?.label;
    if (found) return withType(type, found);
    const state = (item.after ?? item.before) as Row | null;
    return state ? withType(type, describeRecord(type, state)) : `${item.tableName} #${item.recordId}`;
  };
  const showLinks = await findShowLinks(
    rows.flatMap((row) =>
      row.items.map((item) => ({
        changesetId: row.id,
        tableName: item.tableName,
        recordId: item.recordId,
        before: item.before as Row | null,
        after: item.after as Row | null,
      })),
    ),
  );
  return rows.map((row) => {
    const items = row.items.map((item) => ({
      position: item.position,
      tableName: item.tableName,
      label: labelOf(item),
      recordId: item.recordId,
      action: item.action,
      before: item.before as Row | null,
      after: item.after as Row | null,
    }));
    const readoutItems = row.items.map((item, index) => {
      const found = namesOf.get(item);
      const detail = item.detail ? (item.detail as unknown as ItemDetail) : found ? { links: found.links, parent: null } : null;
      return storedReadoutItem({ ...items[index], type: (modelOfTable(item.tableName) ?? item.tableName), detail });
    });
    const readout = buildReadout(readoutItems);
    return {
      id: row.id,
      path: row.path,
      status: row.status,
      undoesId: row.undoesId,
      isPublic: row.isPublic,
      summary: row.summary,
      createdAt: row.createdAt,
      appliedAt: row.appliedAt,
      userEmail: row.user.email,
      userRole: row.user.role,
      evidence: describeChangeEvidence(row),
      shows: showLinks.get(row.id) ?? [],
      counts: readout.counts,
      readout: renderReadout(readout),
      readoutData: readout,
      items,
    };
  });
}
