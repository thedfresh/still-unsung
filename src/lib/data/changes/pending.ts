import { getPrisma } from "@/lib/db";
import type { Row } from "@/lib/changes/labels";
import type { PreviewItem } from "@/lib/changes/preview-format";
import { buildReadout, type Readout } from "@/lib/changes/readout";
import { isKnownType, modelInfo } from "@/lib/content-access";
import { parseEdits } from "@/lib/validation/content";
import { describeItems } from "@/lib/data/changes/describe";
import { countsOfSummary, trialRun } from "@/lib/data/changes/preview";
import { undoItems, undoTargetOf, UndoRefused } from "@/lib/data/changes/undo-items";
import { findShowLinks, type ShowLink } from "@/lib/data/changes/show-links";
import { CHANGES_PAGE_SIZE, describeChangeEvidence, EVIDENCE_INCLUDE } from "@/lib/data/changes/list";
import { ConflictAbort, writeEdits, type VersionConflict } from "@/lib/data/changes/write-edits";
import { getShowEditData } from "@/lib/data/shows/edit";
import { AppError } from "@/lib/errors";
import type { StoredEvidence } from "@/lib/evidence-choice";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { writePathOf, type Actor } from "@/lib/roles";

/** The most previews that the list shows. A user may hold at most 20 open previews at once. */
const LIST_LIMIT = 50;

/**
 * What a preview is now. `open`: it can still be applied. `expired`: its token ran out. `used`:
 * its token was claimed but the apply did not finish. `discarded`: the admin discarded it.
 * `applied`: it was applied (and maybe undone).
 */
export type PendingState = "open" | "expired" | "used" | "discarded" | "applied";

export interface PendingPreview {
  id: number;
  state: PendingState;
  /** For an applied change: the page of the Changes log that lists it. Null otherwise. */
  appliedPage: number | null;
  userEmail: string | null;
  userRole: string;
  evidence: string;
  createdAt: Date;
  expiresAt: Date | null;
  /** The counts sentence stored with the preview, for example "Added 1 show." */
  counts: string;
  /** The proposed change as cards. Null unless the preview is open and still valid. */
  readout: Readout | null;
  /** Why an open preview cannot be applied now: a record changed, or a list value is missing. */
  warnings: string[];
}

/** Thrown at the end of the trial run to roll back everything it wrote. */
class Rollback extends Error {
  constructor(readonly items: PreviewItem[]) {
    super("rollback");
  }
}

export async function changesetExists(id: number): Promise<boolean> {
  return (await getPrisma().changeset.count({ where: { id } })) > 0;
}

/** The stored edits, run again as the preview ran them, in a transaction that always rolls back. */
async function rebuildItems(plan: unknown, actor: Actor): Promise<{ items: PreviewItem[] | null; warnings: string[] }> {
  const undoOf = undoTargetOf(plan);
  const edits = undoOf === null ? parseEdits(plan, writePathOf(actor), { built: true }) : [];
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (undoOf !== null) throw new Rollback(await describeItems(tx, await undoItems(tx, undoOf, actor)));
      const { warnings } = await trialRun(tx, edits);
      if (warnings.length > 0) return { items: null, warnings };
      throw new Rollback(await describeItems(tx, await writeEdits(tx, edits)));
    }, { timeout: 30_000 });
  } catch (err) {
    if (err instanceof Rollback) return { items: err.items, warnings: [] };
    if (err instanceof UndoRefused) return { items: null, warnings: err.messages };
    // The records changed since the preview: the plan no longer fits. Say so on the page.
    if (err instanceof AppError) return { items: null, warnings: [err.message] };
    if (err instanceof ConflictAbort) return { items: null, warnings: err.conflicts.map(conflictMessage) };
    throw err;
  }
}

/** One plain line for a record that changed since the preview. */
function conflictMessage(c: VersionConflict): string {
  return c.current
    ? `Edit ${c.index}: ${c.type} ${c.id} changed since the preview (it was version ${c.expectedRev}, it is now version ${String(c.current.rev)}).`
    : `Edit ${c.index}: ${c.type} ${c.id} does not exist now.`;
}

/** Each item gets the show it sits in, when that show has a page, so its card can link to it. */
async function withShowIds(items: PreviewItem[]): Promise<PreviewItem[]> {
  const links = await findShowLinks(
    items.map((item, index) => ({
      changesetId: index,
      tableName: modelInfo(item.type).table,
      recordId: Number((item.after as Row).id),
      before: item.before,
      after: item.after,
    })),
  );
  return items.map((item, index) => ({ ...item, showId: (links.get(index) as ShowLink[] | undefined)?.[0]?.id ?? null }));
}

/**
 * The cards of a preview, as the admin reviews it: an editor's review step and an agent's open
 * preview both show this, so the admin reads one description of a change before it applies.
 */
export async function previewReadout(items: PreviewItem[]): Promise<Readout> {
  return buildReadout(await withShowIds(items));
}

/** The page of the Changes log that holds an applied change: the log is newest first. */
async function pageOfApplied(row: { id: number; appliedAt: Date | null }): Promise<number> {
  if (!row.appliedAt) return 1;
  const newer = await getPrisma().changeset.count({
    where: {
      status: { in: ["APPLIED", "UNDONE"] },
      OR: [{ appliedAt: { gt: row.appliedAt } }, { appliedAt: row.appliedAt, id: { gt: row.id } }],
    },
  });
  return Math.floor(newer / CHANGES_PAGE_SIZE) + 1;
}

/**
 * One preview, for its page. An open preview is rebuilt from the stored edits: the same trial run
 * as the preview, rolled back, then described. This never writes. Null when no such changeset exists.
 */
export async function getPendingPreview(id: number): Promise<PendingPreview | null> {
  const row = await getPrisma().changeset.findUnique({
    where: { id },
    include: { user: { select: { email: true, role: true } }, ...EVIDENCE_INCLUDE },
  });
  if (!row) return null;
  const now = Date.now();
  const state: PendingState =
    row.status !== "PREVIEWED"
      ? "applied"
      : !row.previewToken && row.plan === null && row.previewExpiresAt !== null
        ? "discarded"
        : !row.previewToken || row.plan === null
        ? "used"
        : !row.previewExpiresAt || row.previewExpiresAt.getTime() < now
          ? "expired"
          : "open";
  let readout: Readout | null = null;
  let warnings: string[] = [];
  if (state === "open") {
    const rebuilt = await rebuildItems(row.plan, { id: row.userId, role: row.user.role });
    warnings = rebuilt.warnings;
    if (rebuilt.items) readout = await previewReadout(rebuilt.items);
  }
  return {
    ...previewFacts(row, readout, warnings),
    state,
    appliedPage: state === "applied" ? await pageOfApplied(row) : null,
    userRole: row.user.role,
  };
}

type PreviewRow = Parameters<typeof describeChangeEvidence>[0] & {
  id: number;
  createdAt: Date;
  previewExpiresAt: Date | null;
  summary: string;
  user: { email: string | null };
};

/** What a preview's page and the show editor's drawer both say of a preview: who, the evidence, when, and the cards. */
function previewFacts(row: PreviewRow, readout: Readout | null, warnings: string[]) {
  return {
    id: row.id,
    userEmail: row.user.email,
    evidence: describeChangeEvidence(row),
    createdAt: row.createdAt,
    expiresAt: row.previewExpiresAt,
    counts: readout?.counts ?? countsOfSummary(row.summary),
    readout,
    warnings,
  };
}

/** A changeset that is an open preview now: not applied, its token unused, not expired. */
const openPreviewWhere = () => ({ status: "PREVIEWED" as const, previewToken: { not: null }, previewExpiresAt: { gt: new Date() } });

/** One record an agent's proposal writes, for the marks in the show editor (HSA-232). */
export interface ProposedRecord {
  op: "create" | "update" | "delete";
  type: string;
  /** The record's ID. A new record has the ID of the trial run, which no stored record has. */
  id: number;
  label: string;
  /** The fields that say where the record hangs, and a row's place in its set. */
  parent: { showId?: number; setId?: number; segmentId?: number; entityId?: number; fromId?: number; sortKey?: string };
}

/** An agent's open proposal on one show, as the show editor shows it (HSA-232). */
export interface ShowProposal {
  id: number;
  userEmail: string | null;
  evidence: string;
  createdAt: Date;
  expiresAt: Date | null;
  counts: string;
  /** The proposal as cards; null when it cannot be applied now (then `warnings` says why). */
  readout: Readout | null;
  warnings: string[];
  records: ProposedRecord[];
}

/** The most proposals on one show that the editor rebuilds, oldest first. */
const PROPOSAL_LIMIT = 20;

const PARENT_FIELDS = ["showId", "setId", "segmentId", "entityId", "fromId", "sortKey"] as const;

function proposedRecord(item: PreviewItem): ProposedRecord {
  const row: Row = { ...(item.before ?? {}), ...item.after };
  const parent: Record<string, number | string> = {};
  for (const field of PARENT_FIELDS) {
    const value = row[field];
    if (typeof value === "number" || (field === "sortKey" && typeof value === "string")) parent[field] = value;
  }
  return { op: item.op, type: item.type, id: Number(row.id), label: item.label, parent };
}

/**
 * The stored plans that name one show, for open previews that are not rebuilt yet: each edit's
 * record and the parent its fields name. A row or a set climbs to its show by its own ID. One
 * batched lookup serves all plans, so the cost does not grow with their number.
 */
async function planIdsOnShow(rows: Array<{ id: number; plan: unknown }>, showId: number): Promise<Set<number>> {
  const items = rows.flatMap((row) => {
    const edits = Array.isArray(row.plan) ? (row.plan as Array<{ type?: unknown; id?: unknown; fields?: unknown }>) : [];
    return edits.flatMap((edit) => {
      if (typeof edit?.type !== "string" || !isKnownType(edit.type)) return [];
      const id = typeof edit.id === "number" ? edit.id : 0;
      const fields = edit.fields && typeof edit.fields === "object" ? (edit.fields as Row) : {};
      const own = edit.type === "Segment" ? { segmentId: id } : edit.type === "Set" ? { setId: id } : {};
      return [{ changesetId: row.id, tableName: modelInfo(edit.type).table, recordId: id, before: null, after: { ...fields, ...own, id } }];
    });
  });
  const links = await findShowLinks(items);
  return new Set([...links].filter(([, list]) => list.some((link) => link.id === showId)).map(([changesetId]) => changesetId));
}

/**
 * Whether an open agent preview names this show in its stored plan. The editor's Apply and
 * Discard ask this first: a changeset of another path or another show is refused.
 */
export async function proposalNamesShow(changesetId: number, showId: number): Promise<boolean> {
  const row = await getPrisma().changeset.findFirst({ where: { id: changesetId, path: "MCP" }, select: { id: true, plan: true } });
  return row !== null && (await planIdsOnShow([row], showId)).has(row.id);
}

/** The editor acts only on an agent's proposal whose stored plan names the show it holds. */
export async function requireProposalOnShow(changesetId: number, showId: number): Promise<void> {
  if (!(await proposalNamesShow(changesetId, showId))) throw new AppError("not_found", "This proposal is not on this show.");
}

/**
 * The open proposals of agents that touch one show, oldest first (HSA-232): the show editor's
 * notice, drawer and marks. One batched lookup over the stored plans finds the previews that name
 * this show; only those are rebuilt (at most PROPOSAL_LIMIT), as the pending page rebuilds them,
 * so the editor and that page read the same cards. With none, no trial run happens. Nothing is written.
 */
export async function openProposalsForShow(showId: number): Promise<ShowProposal[]> {
  const all = await getPrisma().changeset.findMany({
    where: { ...openPreviewWhere(), path: "MCP" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { user: { select: { email: true, role: true } }, ...EVIDENCE_INCLUDE },
  });
  const named = await planIdsOnShow(all, showId);
  const rows = all.filter((row) => named.has(row.id)).slice(0, PROPOSAL_LIMIT);
  const out: ShowProposal[] = [];
  for (const row of rows) {
    const rebuilt = await rebuildItems(row.plan, { id: row.userId, role: row.user.role });
    const items = rebuilt.items ? await withShowIds(rebuilt.items) : null;
    if (items && !items.some((item) => item.showId === showId)) continue;
    out.push({ ...previewFacts(row, items ? buildReadout(items) : null, rebuilt.warnings), records: (items ?? []).map(proposedRecord) });
  }
  return out;
}

/**
 * What "Copy into my draft" reads of a proposal (HSA-395): the show before and after it, its
 * evidence and the records it writes; or why it cannot be copied.
 */
export type ProposalOutcome =
  | { ok: true; before: ShowEditData; after: ShowEditData; evidence: StoredEvidence; records: ProposedRecord[] }
  | { ok: false; reasons: string[] };

/** Thrown at the end of the copy's trial run to roll back everything it wrote. */
class CopyRollback extends Error {
  constructor(readonly outcome: ProposalOutcome) {
    super("rollback");
  }
}

/**
 * HSA-395: the show as stored now and as the proposal would leave it, read inside one trial run
 * that always rolls back, so the draft can take the proposal's changes as its own. The records it
 * writes come too: the draft checks that it holds each one (`copyProposal`). Refused, with the
 * reasons, when the proposal cannot be applied now. Nothing is written.
 */
export async function proposalOutcome(changesetId: number, showId: number): Promise<ProposalOutcome> {
  const row = await getPrisma().changeset.findFirst({ where: { ...openPreviewWhere(), id: changesetId, path: "MCP" }, include: { user: { select: { role: true } } } });
  if (!row) return { ok: false, reasons: ["This proposal is no longer open."] };
  if (undoTargetOf(row.plan) !== null) return { ok: false, reasons: ["An undo is applied or discarded whole."] };
  const evidence: StoredEvidence = { ownKnowledge: row.ownKnowledge, sourceId: row.sourceId, recordingId: row.recordingId, contributorId: row.contributorId, place: row.place };
  const edits = parseEdits(row.plan, writePathOf({ id: row.userId, role: row.user.role }), { built: true });
  try {
    await getPrisma().$transaction(
      async (tx) => {
        const read = (db: typeof tx) => getShowEditData(showId, db as unknown as Parameters<typeof getShowEditData>[1]);
        const before = await read(tx);
        if (!before) throw new CopyRollback({ ok: false, reasons: ["The show does not exist."] });
        const { warnings } = await trialRun(tx, edits);
        if (warnings.length > 0) throw new CopyRollback({ ok: false, reasons: warnings });
        const records = (await describeItems(tx, await writeEdits(tx, edits))).map(proposedRecord);
        const after = await read(tx);
        if (!after) throw new CopyRollback({ ok: false, reasons: ["It deletes the show."] });
        throw new CopyRollback({ ok: true, before, after, evidence, records });
      },
      { timeout: 30_000 },
    );
  } catch (err) {
    if (err instanceof CopyRollback) return err.outcome;
    if (err instanceof AppError) return { ok: false, reasons: [err.message] };
    if (err instanceof ConflictAbort) return { ok: false, reasons: err.conflicts.map(conflictMessage) };
    throw err;
  }
  throw new Error("The trial run always rolls back.");
}

export interface PendingLine {
  id: number;
  counts: string;
  userEmail: string | null;
  evidence: string;
  createdAt: Date;
  expiresAt: Date;
}

/** The open previews, newest first: one line each. Nothing is rebuilt here; the counts are stored. */
export async function listPendingPreviews(): Promise<PendingLine[]> {
  const rows = await getPrisma().changeset.findMany({
    where: openPreviewWhere(),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: LIST_LIMIT,
    include: { user: { select: { email: true } }, ...EVIDENCE_INCLUDE },
  });
  return rows.map((row) => ({
    id: row.id,
    counts: countsOfSummary(row.summary),
    userEmail: row.user.email,
    evidence: describeChangeEvidence(row),
    createdAt: row.createdAt,
    expiresAt: row.previewExpiresAt as Date,
  }));
}
