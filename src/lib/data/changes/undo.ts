import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { withType } from "@/lib/changes/labels";
import type { PreviewItem } from "@/lib/changes/preview-format";
import { buildReadout, countsSentence, type Readout } from "@/lib/changes/readout";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writePathOf, type Actor } from "@/lib/roles";
import { hashToken } from "@/lib/tokens";
import { applyChanges } from "@/lib/data/changes/apply";
import { describeItems } from "@/lib/data/changes/describe";
import { SAVE_TRANSACTION_TIMEOUT_MS } from "@/lib/data/changes/limits";
import { PREVIEW_MINUTES, type PreviewResult } from "@/lib/data/changes/preview";
import { undoItems, UndoRefused } from "@/lib/data/changes/undo-items";

const MAX_LIVE_PREVIEWS = 20;

/** Thrown at the end of a trial run to roll back everything it wrote. */
class Rollback extends Error {
  constructor(readonly items: PreviewItem[]) {
    super("rollback");
  }
}

/** Run the undo for real inside a transaction that always rolls back. Returns the items, or the reasons it is refused. */
async function trial(changesetId: number, actor: Actor): Promise<{ items: PreviewItem[]; messages: string[] }> {
  try {
    await getPrisma().$transaction(async (tx) => {
      throw new Rollback(await describeItems(tx, await undoItems(tx, changesetId, actor)));
    }, { timeout: SAVE_TRANSACTION_TIMEOUT_MS });
  } catch (err) {
    if (err instanceof Rollback) return { items: err.items, messages: [] };
    if (err instanceof UndoRefused) return { items: [], messages: err.messages };
    throw err;
  }
  return { items: [], messages: [] };
}

/** What an undo would do now, for the confirm page. Nothing is saved. */
export async function dryRunUndo(actor: Actor, changesetId: number): Promise<{ readout: Readout | null; messages: string[] }> {
  const { items, messages } = await trial(changesetId, actor);
  return { readout: messages.length > 0 ? null : buildReadout(items), messages };
}

/**
 * Preview an undo, as `previewChanges` previews edits. The preview is saved as a changeset with
 * a one-time token; `applyChanges` with that token does the undo. A refusal comes back as
 * warnings and no token.
 */
export async function previewUndo(actor: Actor, changesetId: number): Promise<PreviewResult> {
  const db = getPrisma();
  const userId = actor.id;
  const path = writePathOf(actor);
  const evidence = `undo of change ${changesetId}`;
  const base = { items: [], isPublic: false, expiresAt: null, token: null, changesetId: null, conflicts: [], evidence };
  const live = await db.changeset.count({ where: { userId, previewToken: { not: null }, previewExpiresAt: { gt: new Date() } } });
  if (live >= MAX_LIVE_PREVIEWS) throw new AppError("rate_limited", "Too many open previews. Apply one or wait for them to expire.");
  const { items, messages } = await trial(changesetId, actor);
  if (messages.length > 0) return { ...base, warnings: messages };
  // The undo carries the evidence of the change it undoes: the changesets table needs some evidence.
  const original = await db.changeset.findUniqueOrThrow({ where: { id: changesetId }, select: { sourceId: true, recordingId: true, contributorId: true, ownKnowledge: true } });
  const token = `suprev_${randomBytes(24).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + PREVIEW_MINUTES * 60_000);
  const names = items.map((i) => withType(i.type, i.label)).slice(0, 3).join("; ");
  const changeset = await db.changeset.create({
    data: {
      userId,
      path,
      status: "PREVIEWED",
      isPublic: false,
      sourceId: original.sourceId,
      recordingId: original.recordingId,
      contributorId: original.contributorId,
      ownKnowledge: original.ownKnowledge,
      summary: `${countsSentence(items)} Undoes change ${changesetId}: ${names}`.slice(0, 500),
      previewToken: hashToken(token),
      plan: { undo: changesetId } as Prisma.InputJsonValue,
      previewExpiresAt: expiresAt,
    },
    select: { id: true },
  });
  return { ...base, items, warnings: [], expiresAt, token, changesetId: changeset.id };
}

export type UndoResult = { status: "undone"; changesetId: number } | { status: "refused"; messages: string[] };

/** Undo a changeset in one step, for the admin Changes page: the same preview and apply as the MCP tool. */
export async function undoAsAdmin(actor: Actor, changesetId: number): Promise<UndoResult> {
  const preview = await previewUndo(actor, changesetId);
  if (!preview.token) return { status: "refused", messages: preview.warnings.length > 0 ? preview.warnings : ["Nothing was undone."] };
  const result = await applyChanges(actor, preview.token);
  if (result.ok) return { status: "undone", changesetId: result.changesetId };
  if (result.reason === "blocked") return { status: "refused", messages: result.messages };
  return { status: "refused", messages: ["A record changed while the undo ran. Nothing was undone."] };
}
