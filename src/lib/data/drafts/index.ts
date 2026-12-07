import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { Tx } from "@/lib/data/changes/rows";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/lib/roles";
import { MAX_DRAFT_LENGTH, type DraftKind, type DraftRef } from "@/lib/validation/drafts";

/**
 * Server drafts (architecture 3.8; Q14). An editor's unsaved work is kept here, one draft per
 * person per record, so it follows the curator from one device to another. A draft is not
 * content: it makes no changeset, and no reader or agent sees it. A save or a discard clears it.
 *
 * The body is the editor's own state: the records as the editor read them, each with its `rev`,
 * and the work not yet saved. The editor turns it into edits for the shared save; the server
 * keeps it as it comes. Only the admin edits through the editors, so only the admin has drafts.
 */

function assertEditor(actor: Actor): void {
  if (actor.role !== "ADMIN") throw new AppError("forbidden");
}

const whereOf = (actor: Actor, ref: DraftRef) => ({ userId_kind_recordKey: { userId: actor.id, kind: ref.kind, recordKey: ref.key } });

/** The actor's draft of this record, or null when there is none. */
export async function loadDraft(actor: Actor, ref: DraftRef): Promise<unknown> {
  assertEditor(actor);
  const row = await getPrisma().draft.findUnique({ where: whereOf(actor, ref), select: { body: true } });
  return row?.body ?? null;
}

/** Keep the actor's draft of this record, in place of the one kept before. */
export async function saveDraft(actor: Actor, ref: DraftRef, body: unknown, db: Pick<Tx, "draft"> = getPrisma()): Promise<void> {
  assertEditor(actor);
  const text = JSON.stringify(body ?? null);
  if (body === null || body === undefined || text.length > MAX_DRAFT_LENGTH) {
    throw new AppError("invalid_input", "The draft is empty or too large to keep.");
  }
  const value = JSON.parse(text) as Prisma.InputJsonValue;
  await db.draft.upsert({
    where: whereOf(actor, ref),
    create: { userId: actor.id, kind: ref.kind, recordKey: ref.key, body: value },
    update: { body: value },
  });
}

/** Clear the actor's draft of this record. Nothing happens when there is none. */
export async function discardDraft(actor: Actor, ref: DraftRef): Promise<void> {
  assertEditor(actor);
  await getPrisma().draft.deleteMany({ where: { userId: actor.id, kind: ref.kind, recordKey: ref.key } });
}

/** One kept draft, for the Drafts tab: which editor, which record, and when it was last kept. */
export interface DraftLine {
  kind: DraftKind;
  key: string;
  updatedAt: Date;
}

/** The actor's kept drafts, the newest first. The body is not read. */
export async function listDrafts(actor: Actor): Promise<DraftLine[]> {
  assertEditor(actor);
  const rows = await getPrisma().draft.findMany({
    where: { userId: actor.id },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: { kind: true, recordKey: true, updatedAt: true },
  });
  return rows.map((row) => ({ kind: row.kind as DraftKind, key: row.recordKey, updatedAt: row.updatedAt }));
}

/** How many drafts the actor keeps. One query. */
export async function countKeptDrafts(actor: Actor): Promise<number> {
  assertEditor(actor);
  return getPrisma().draft.count({ where: { userId: actor.id } });
}
