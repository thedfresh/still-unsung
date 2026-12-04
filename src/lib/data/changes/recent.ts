import type { PrismaClient } from "@/generated/prisma/client";
import type { ChangeLine } from "@/lib/changes/line-text";
import { getPrisma } from "@/lib/db";
import { describeChangeEvidence, EVIDENCE_INCLUDE } from "@/lib/data/changes/list";
import { listPendingPreviews } from "@/lib/data/changes/pending";
import { countsOfSummary } from "@/lib/data/changes/preview";

/**
 * The short lists of changes that the MCP tool `list_changes` gives (architecture 3.5: the changes
 * module's `recent` and `pending`). One line for each change: no readout, no items. The Changes
 * page keeps the full readout (`listChangesets`).
 */

/** The most lines one call gives. */
export const MAX_CHANGE_LINES = 50;

/** The latest applied (and undone) changes, newest first. */
export async function recentChanges(limit = 20, db: PrismaClient = getPrisma()): Promise<ChangeLine[]> {
  const take = Math.min(Math.max(limit, 1), MAX_CHANGE_LINES);
  const rows = await db.changeset.findMany({ where: { status: { in: ["APPLIED", "UNDONE"] } }, take, orderBy: [{ appliedAt: "desc" }, { id: "desc" }], include: { ...EVIDENCE_INCLUDE, user: { select: { email: true } } } });
  return rows.map((row) => ({
    id: row.id,
    state: row.status === "UNDONE" ? "undone" : "applied",
    counts: countsOfSummary(row.summary),
    who: row.user.email,
    evidence: describeChangeEvidence(row),
    at: row.appliedAt ?? row.createdAt,
    undoes: row.undoesId,
  }));
}

/** The open previews, newest first (the pending list of the admin). */
export async function pendingChanges(limit = 20): Promise<ChangeLine[]> {
  const lines = await listPendingPreviews();
  return lines.slice(0, Math.min(Math.max(limit, 1), MAX_CHANGE_LINES)).map((line) => ({
    id: line.id,
    state: "pending",
    counts: line.counts,
    who: line.userEmail,
    evidence: line.evidence,
    at: line.createdAt,
    undoes: null,
  }));
}
