import { same } from "@/lib/same-value";
import { saveDraft } from "@/lib/data/drafts";
import { discardPreview } from "@/lib/data/changes/apply";
import { recordDraftKey } from "@/lib/validation/drafts";
import { getPrisma } from "@/lib/db";
import type { Row } from "@/lib/changes/labels";
import type { PreviewItem } from "@/lib/changes/preview-format";
import { buildReadout, type Readout } from "@/lib/changes/readout";
import { isKnownType, modelInfo } from "@/lib/content-access";
import { parseEdits } from "@/lib/validation/content";
import { describeItems } from "@/lib/data/changes/describe";
import { SAVE_TRANSACTION_TIMEOUT_MS } from "@/lib/data/changes/limits";
import { countsOfSummary, trialRun } from "@/lib/data/changes/preview";
import { undoItems, undoTargetOf, UndoRefused } from "@/lib/data/changes/undo-items";
import { findShowLinks, type ShowLink } from "@/lib/data/changes/show-links";
import { CHANGES_PAGE_SIZE, describeChangeEvidence, EVIDENCE_INCLUDE } from "@/lib/data/changes/list";
import type { Tx } from "@/lib/data/changes/rows";
import { ConflictAbort, writeEdits, type VersionConflict } from "@/lib/data/changes/write-edits";
import { rewriteRenamedLinks } from "@/lib/data/compound/rename-links";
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
class Rollback<T> extends Error {
  constructor(readonly result: Trial<T>) {
    super("rollback");
  }
}

/**
 * What a trial run of the stored plan found. `items` is null when the plan does not fit now: the
 * reasons are in `warnings`. `before` and `after` are what the caller's read saw, when it gave one.
 */
interface Trial<T> {
  items: PreviewItem[] | null;
  warnings: string[];
  /** What a rename leaves unchanged (HSA-433), found again from the stored plan. */
  notes?: string[];
  before?: T;
  after?: T;
}

export async function changesetExists(id: number): Promise<boolean> {
  return (await getPrisma().changeset.count({ where: { id } })) > 0;
}

/**
 * The stored edits, run again as the preview ran them, in a transaction that always rolls back.
 * The one trial run of a stored plan: the preview's page reads its items from it, and "Copy into
 * my draft" (HSA-395) gives it `read`, to read the show before the edits and after them.
 */
async function trialOf<T = never>(plan: unknown, actor: Actor, read?: (tx: Tx) => Promise<T>): Promise<Trial<T>> {
  const undoOf = undoTargetOf(plan);
  const edits = undoOf === null ? parseEdits(plan, writePathOf(actor)) : [];
  try {
    return await getPrisma().$transaction(async (tx) => {
      const before = read ? await read(tx) : undefined;
      if (undoOf !== null) throw new Rollback<T>({ items: await describeItems(tx, await undoItems(tx, undoOf, actor)), warnings: [], before });
      const { warnings } = await trialRun(tx, edits);
      if (warnings.length > 0) return { items: null, warnings };
      // The stored plan has the text updates already; this finds the texts a rename leaves as they are.
      const { notes } = await rewriteRenamedLinks(tx, plan);
      const items = await describeItems(tx, await writeEdits(tx, edits));
      throw new Rollback<T>({ items, warnings: [], notes, before, after: read ? await read(tx) : undefined });
    }, { timeout: SAVE_TRANSACTION_TIMEOUT_MS });
  } catch (err) {
    if (err instanceof Rollback) return (err as Rollback<T>).result;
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
export async function previewReadout(items: PreviewItem[], notes: readonly string[] = []): Promise<Readout> {
  const readout = buildReadout(await withShowIds(items));
  // The notes of the preview (what the save leaves unchanged, HSA-433) go under the lines the items give.
  return notes.length > 0 ? { ...readout, notes: [...(readout.notes ?? []), ...notes] } : readout;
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

/** The page of the Changes log that holds one change, or 1 when there is no such applied change. */
export async function pageOfChange(id: number): Promise<number> {
  const row = await getPrisma().changeset.findFirst({ where: { id, status: { in: ["APPLIED", "UNDONE"] } }, select: { id: true, appliedAt: true } });
  return row ? pageOfApplied(row) : 1;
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
    const rebuilt = await trialOf(row.plan, { id: row.userId, role: row.user.role });
    warnings = rebuilt.warnings;
    if (rebuilt.items) readout = await previewReadout(rebuilt.items, rebuilt.notes);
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
export const openPreviewWhere = () => ({ status: "PREVIEWED" as const, previewToken: { not: null }, previewExpiresAt: { gt: new Date() } });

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

/** The columns one create or update of the plan writes (HSA-395). A new record has no ID yet. */
export interface WrittenFields {
  op: "create" | "update";
  type: string;
  id: number | null;
  fields: string[];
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
 * HSA-395: keep the draft that holds a copied proposal and discard the proposal, in one
 * transaction. If the draft cannot be kept, or the proposal is no longer open, nothing changes:
 * the proposal is never gone while the copy exists only in the editor's memory.
 */
export async function keepCopiedProposal(actor: Actor, changesetId: number, showId: number, body: unknown): Promise<void> {
  await requireProposalOnShow(changesetId, showId);
  const doc = (body ?? {}) as { v?: unknown; work?: { showId?: unknown }; base?: { showId?: unknown } };
  if (!(doc.v === 1 && doc.work?.showId === showId && doc.base?.showId === showId)) throw new AppError("invalid_input", "The draft is not a draft of this show.");
  await getPrisma().$transaction(async (tx) => {
    await saveDraft(actor, { kind: "show", key: recordDraftKey(showId) }, body, tx);
    await discardPreview(actor, changesetId, tx);
  });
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
    const rebuilt = await trialOf(row.plan, { id: row.userId, role: row.user.role });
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
  | { ok: true; before: ShowEditData; after: ShowEditData; evidence: StoredEvidence; records: ProposedRecord[]; written: WrittenFields[] }
  | { ok: false; reasons: string[] };

/**
 * HSA-395: the show as stored now and as the proposal would leave it, read inside one trial run
 * that always rolls back (`trialOf`), so the draft can take the proposal's changes as its own. The
 * records and fields it writes come too: the draft checks that it holds each one (`copyProposal`).
 * Refused, with the reasons, when the proposal cannot be applied now. Nothing is written.
 */
export async function proposalOutcome(changesetId: number, showId: number): Promise<ProposalOutcome> {
  const row = await getPrisma().changeset.findFirst({ where: { ...openPreviewWhere(), id: changesetId, path: "MCP" }, include: { user: { select: { role: true } } } });
  if (!row) return { ok: false, reasons: ["This proposal is no longer open."] };
  if (undoTargetOf(row.plan) !== null) return { ok: false, reasons: ["An undo is applied or discarded whole."] };
  const actor = { id: row.userId, role: row.user.role };
  const evidence: StoredEvidence = { ownKnowledge: row.ownKnowledge, sourceId: row.sourceId, recordingId: row.recordingId, contributorId: row.contributorId, place: row.place };
  const trial = await trialOf(row.plan, actor, (tx) => getShowEditData(showId, tx as unknown as Parameters<typeof getShowEditData>[1]));
  if (!trial.items) return { ok: false, reasons: trial.warnings };
  if (!trial.before) return { ok: false, reasons: ["The show does not exist."] };
  if (!trial.after) return { ok: false, reasons: ["It deletes the show."] };
  // The columns each create or update writes: an update names only the ones that change a value.
  const written: WrittenFields[] = parseEdits(row.plan, writePathOf(actor)).flatMap((edit) => {
    if (edit.op === "delete") return [];
    const item = edit.op === "update" ? trial.items?.find((i) => i.type === edit.type && Number((i.after as Row).id) === edit.id) : undefined;
    const fields = Object.keys(edit.fields).filter((f) => (edit.op === "create" ? edit.fields[f] !== null : !same(item?.before?.[f], (item?.after as Row | undefined)?.[f])));
    return [{ op: edit.op, type: edit.type, id: edit.id ?? null, fields }];
  });
  return { ok: true, before: trial.before, after: trial.after, evidence, records: trial.items.map(proposedRecord), written };
}

/** How many previews are open now: the same `openPreviewWhere` as the list. One query. */
export function countOpenPreviews(): Promise<number> {
  return getPrisma().changeset.count({ where: openPreviewWhere() });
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
