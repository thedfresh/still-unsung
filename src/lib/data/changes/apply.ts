import { Prisma } from "@/generated/prisma/client";
import { modelInfo } from "@/lib/content-access";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writePathOf, type Actor } from "@/lib/roles";
import { SAVE_TRANSACTION_TIMEOUT_MS } from "@/lib/data/changes/limits";
import { agentSelfApplyOn, SELF_APPLY_OFF_MESSAGE } from "@/lib/mcp/self-apply";
import { hashToken } from "@/lib/tokens";
import { parseEdits } from "@/lib/validation/content";
import { withType, type Row } from "@/lib/changes/labels";
import type { Tx } from "@/lib/data/changes/rows";
import { describeItems, itemDetail } from "@/lib/data/changes/describe";
import { findRulesPageRefusals, touchesRulesPage } from "@/lib/data/changes/rules-page";
import { markUndone, undoItems, undoTargetOf, UndoRefused } from "@/lib/data/changes/undo-items";
import {
  ConflictAbort,
  findConflicts,
  findMissingListValues,
  writeEdits,
  type VersionConflict,
} from "@/lib/data/changes/write-edits";

export interface ConflictReport {
  index: number;
  record: string;
  expectedRev: number;
  /** The stored record now; null when it no longer exists. */
  current: Row | null;
  /** The fields the agent wanted to write. */
  proposed: Record<string, unknown>;
}

export type ApplyResult =
  | { ok: true; changesetId: number; applied: Array<{ op: string; record: string }> }
  | { ok: false; reason: "conflict"; conflicts: ConflictReport[] }
  | { ok: false; reason: "blocked"; messages: string[] };

const GONE = "This preview token is unknown, already used or expired. Make a new preview.";

type Claimed = NonNullable<Awaited<ReturnType<ReturnType<typeof getPrisma>["changeset"]["findUnique"]>>>;

/** The open preview, by its token or (for the admin) by its number; null when there is none. */
async function findOpen(by: { token: string } | { changesetId: number }): Promise<Claimed | null> {
  const db = getPrisma();
  const changeset =
    "token" in by ? await db.changeset.findUnique({ where: { previewToken: hashToken(by.token) } }) : await db.changeset.findUnique({ where: { id: by.changesetId } });
  const live = changeset && changeset.status === "PREVIEWED" && changeset.previewToken !== null && changeset.plan !== null;
  if (!live || !changeset.previewExpiresAt || changeset.previewExpiresAt.getTime() < Date.now()) return null;
  return changeset;
}

/**
 * Claim an open preview. The claim is committed on its own, so a preview applies once even when
 * the apply then fails: a stale preview is dead and its maker makes a new one. A token works only
 * for its own user; the admin may also claim any open preview by its number (an agent's proposal).
 */
async function claim(actor: Actor, by: { token: string } | { changesetId: number }, isPublic: boolean | undefined): Promise<Claimed> {
  const changeset = await findOpen(by);
  const allowed = "token" in by ? changeset?.userId === actor.id : actor.role === "ADMIN";
  if (!changeset || !allowed) throw new AppError("not_found", GONE);
  const claimed = await getPrisma().changeset.updateMany({
    where: { id: changeset.id, previewToken: changeset.previewToken, status: "PREVIEWED" },
    data: { previewToken: null, ...(isPublic === undefined ? {} : { isPublic }) },
  });
  if (claimed.count !== 1) throw new AppError("not_found", GONE);
  return changeset;
}

/**
 * Who proposed a preview, with the limits of its path: an agent's proposal keeps the agent's
 * limits when the admin applies it.
 */
const proposerOf = (changeset: Claimed): Actor => ({ id: changeset.userId, role: changeset.path === "MCP" ? "AGENT" : "ADMIN" });

/**
 * Discard an open preview without applying it: the admin's "Discard" on an agent's proposal.
 * Its token and edits are dropped; the row stays, read as discarded.
 */
export async function discardPreview(actor: Actor, changesetId: number, db: Pick<Tx, "changeset"> = getPrisma()): Promise<void> {
  if (actor.role !== "ADMIN") throw new AppError("forbidden");
  // One conditional write: the token, the plan and the expiry change together, and only for an open
  // preview. The expiry stays set, so the page can tell a discard from an apply that did not finish.
  const dropped = await db.changeset.updateMany({
    where: { id: changesetId, status: "PREVIEWED", previewToken: { not: null }, previewExpiresAt: { gte: new Date() } },
    data: { previewToken: null, plan: Prisma.DbNull, previewExpiresAt: new Date() },
  });
  if (dropped.count !== 1) throw new AppError("not_found", GONE);
}

async function report(conflicts: VersionConflict[]): Promise<ConflictReport[]> {
  return conflicts.map((c) => ({ index: c.index, record: `${c.type} ${c.id}`, expectedRev: c.expectedRev, current: c.current, proposed: c.proposed }));
}

/**
 * Apply a previewed change by its token. Every version is checked again inside the write. If a
 * record changed since the preview, nothing is written and both versions are returned.
 */
export async function applyChanges(actor: Actor, token: string, isPublic?: boolean): Promise<ApplyResult> {
  // With the setting off, only the admin applies an agent's preview (`applyPreviewById`).
  if (actor.role === "AGENT" && !agentSelfApplyOn()) throw new AppError("forbidden", SELF_APPLY_OFF_MESSAGE);
  return applyClaimed(await claim(actor, { token }, isPublic));
}

/** The admin applies an open preview by its number: an agent's proposal, reviewed in the admin. */
export async function applyPreviewById(actor: Actor, changesetId: number): Promise<ApplyResult> {
  return applyClaimed(await claim(actor, { changesetId }, undefined));
}

async function applyClaimed(changeset: Claimed): Promise<ApplyResult> {
  const proposer = proposerOf(changeset);
  // The plan of an undo names the changeset to undo; any other plan is a list of edits.
  const undoOf = undoTargetOf(changeset.plan);
  const edits = undoOf === null ? parseEdits(changeset.plan, writePathOf(proposer)) : [];
  // A change to the import rules page is never public, even when the apply call says so.
  if (await touchesRulesPage(getPrisma(), edits)) {
    await getPrisma().changeset.update({ where: { id: changeset.id }, data: { isPublic: false } });
  }
  // The plan is spent with the token, so a failed apply leaves no stored edits behind.
  await getPrisma().changeset.update({ where: { id: changeset.id }, data: { plan: Prisma.DbNull, previewExpiresAt: null } });
  try {
    return await getPrisma().$transaction(async (tx) => {
      let items;
      if (undoOf !== null) {
        items = await undoItems(tx, undoOf, proposer);
      } else {
        const messages = [...(await findRulesPageRefusals(tx, edits)), ...(await findMissingListValues(tx, edits))];
        if (messages.length > 0) return { ok: false as const, reason: "blocked" as const, messages };
        const conflicts = await findConflicts(tx, edits);
        if (conflicts.length > 0) throw new ConflictAbort(conflicts);
        items = await writeEdits(tx, edits);
      }
      // The same description as the preview: names, links and grouping, saved for the Changes page.
      const described = await describeItems(tx, items, { final: true });
      const labels = described.map((item) => withType(item.type, item.label));
      await tx.changesetItem.createMany({
        data: items.map((item, position) => ({
          label: labels[position],
          detail: { ...itemDetail(described[position]), ...(item.derived ? { derived: item.derived } : {}) } as unknown as Prisma.InputJsonValue,
          changesetId: changeset.id,
          position,
          tableName: modelInfo(item.type).table,
          recordId: item.id,
          action: ({ create: "CREATE", update: "UPDATE", delete: "DELETE" } as const)[item.op],
          expectedRev: item.expectedRev,
          before: (item.before ?? Prisma.DbNull) as Prisma.InputJsonValue,
          after: (item.after ?? Prisma.DbNull) as Prisma.InputJsonValue,
        })),
      });
      await tx.changeset.update({
        where: { id: changeset.id },
        data: { status: "APPLIED", appliedAt: new Date(), plan: Prisma.DbNull, previewExpiresAt: null },
      });
      if (undoOf !== null) await markUndone(tx, changeset.id, undoOf);
      const applied = [];
      for (const [position, item] of items.entries()) applied.push({ op: item.op, record: labels[position] });
      return { ok: true as const, changesetId: changeset.id, applied };
    }, { timeout: SAVE_TRANSACTION_TIMEOUT_MS });
  } catch (err) {
    if (err instanceof ConflictAbort) return { ok: false, reason: "conflict", conflicts: await report(err.conflicts) };
    if (err instanceof UndoRefused) return { ok: false, reason: "blocked", messages: err.messages };
    throw err;
  }
}
