import type { Evidence } from "@/lib/validation/content";
import { showValue } from "@/lib/changes/labels";
import type { Readout } from "@/lib/changes/readout";
import { applyChanges, applyPreviewById, type ApplyResult } from "@/lib/data/changes/apply";
import { previewReadout } from "@/lib/data/changes/pending";
import { previewChanges, type PreviewConflict, type PreviewResult } from "@/lib/data/changes/preview";
import { discardDraft, saveDraft } from "@/lib/data/drafts";
import { AppError } from "@/lib/errors";
import type { DraftRef } from "@/lib/validation/drafts";
import { describeChangeEvidence, EVIDENCE_INCLUDE } from "@/lib/data/changes/list";
import { getPrisma } from "@/lib/db";
import type { CurrentUser, Role } from "@/lib/roles";

/** One record that moved on since the form read it, as words for the form. */
export interface SaveConflict {
  /** For example "Segment 12". */
  record: string;
  expectedRev: number;
  /** The stored version now; null when the record is gone. */
  currentRev: number | null;
  /** What the user tried to save, one line per field. */
  yours: Array<{ field: string; value: string }>;
  /** What is stored now, for the same fields. Empty when the record is gone. */
  stored: Array<{ field: string; value: string }>;
}

export type SaveResult =
  | { status: "saved"; changesetId: number }
  /** Nothing was written yet: the save changes an address, so the editor shows the review first (architecture 5). */
  | { status: "preview"; token: string; changesetId: number; readout: Readout }
  /** Nothing was written because a record changed. `messages` is plain text for the form. */
  | { status: "conflict"; messages: string[]; conflicts: SaveConflict[] }
  /** Nothing was written for another reason, for example a missing list value. */
  | { status: "blocked"; messages: string[] };

export interface SaveInput {
  /** Edits in the shape of the MCP tool: `{ op, type, ref?, id?, rev?, fields, before?, after? }`. */
  edits: unknown;
  evidence: unknown;
  isPublic?: boolean;
  /** The editor's draft that a good save clears (architecture 3.8). */
  draft?: DraftRef;
  /**
   * The draft body that stays when only some changes were saved. A good save keeps it in place
   * of the draft, so the changes not ticked are never lost. Without it, a good save clears the draft.
   */
  remainder?: unknown;
}

/** The review step: the server's preview of the draft, ready to apply with its token. */
export type ReviewResult = Extract<SaveResult, { status: "preview" }> | Exclude<SaveResult, { status: "saved" | "preview" }>;

/** Loaded on first use, so database tests need no Next.js or Auth.js runtime. */
async function requireAdmin(roles: readonly Role[]): Promise<CurrentUser> {
  return (await import("@/lib/current-user")).requireUser(roles);
}

function words(values: Record<string, unknown>, fields: string[]): SaveConflict["yours"] {
  return fields.map((field) => ({ field, value: showValue(values[field]) }));
}

function describeConflict(c: PreviewConflict): SaveConflict {
  const fields = Object.keys(c.proposed);
  const currentRev = c.current && typeof c.current.rev === "number" ? c.current.rev : null;
  return {
    record: c.record,
    expectedRev: c.expectedRev,
    currentRev,
    yours: words(c.proposed, fields),
    stored: c.current ? words(c.current, fields) : [],
  };
}

function conflictMessage(c: SaveConflict): string {
  if (c.currentRev === null) return `${c.record} no longer exists. Nothing was saved.`;
  return `${c.record} changed since you opened it (you read version ${c.expectedRev}, it is now version ${c.currentRev}). Nothing was saved.`;
}

/** `others` are the other problems of the same save, for example a missing list value. */
function conflictResult(list: PreviewConflict[], others: string[] = []): Extract<SaveResult, { status: "conflict" }> {
  const conflicts = list.map(describeConflict);
  return { status: "conflict", messages: [...conflicts.map(conflictMessage), ...others], conflicts };
}

/**
 * Save one admin edit: every edit screen calls this and nothing else. It runs the same preview
 * and apply code as the MCP server, in one step, with path ADMIN and the signed-in user. One
 * save is one changeset. Each update carries the `rev` the form read; a stale `rev` writes
 * nothing and returns both versions. A refusal comes back as plain messages, never as a
 * database error.
 */
export async function saveAdminChanges(input: SaveInput, getUser: GetUser = requireAdmin): Promise<SaveResult> {
  const made = await adminPreview(input, getUser);
  if (!("token" in made)) return made;
  // A change of an address is never applied unseen: return the preview, and the editor opens the review.
  const readout = await previewReadout(made.preview.items, made.preview.notes);
  if (changesAddress(readout)) return { status: "preview", token: made.token, changesetId: made.changesetId, readout };
  return finishApply(made.user, await applyChanges(made.user, made.token), input.draft, input.remainder);
}

/** True when a card moves a record from one address to another (the readout's address line, marked as an overwrite). */
function changesAddress(readout: Readout): boolean {
  return readout.groups.some((group) => group.cards.some((card) => card.fields.some((field) => field.name === "address" && field.overwrite === true)));
}

/** Who may save. Tests pass a fixed user; the default reads the request. */
type GetUser = (roles: readonly Role[]) => Promise<CurrentUser>;

type Made = { user: CurrentUser; preview: PreviewResult; token: string; changesetId: number };

/** The admin's preview of the edits, with its token; or why it cannot be applied. */
async function adminPreview(input: SaveInput, getUser: GetUser): Promise<Made | Exclude<SaveResult, { status: "saved" | "preview" }>> {
  const user = await getUser(["ADMIN"]);
  const preview = await previewChanges(user, input);
  const problem = previewProblem(preview);
  if (problem || !preview.token || preview.changesetId === null) return problem ?? { status: "blocked", messages: ["Nothing was saved."] };
  return { user, preview, token: preview.token, changesetId: preview.changesetId };
}

/** Why a preview cannot be applied, in words for the form; null when it can. */
function previewProblem(preview: PreviewResult): Exclude<SaveResult, { status: "saved" | "preview" }> | null {
  // The preview lists one warning per conflict after the other problems: report every problem at once.
  if (preview.conflicts.length > 0) return conflictResult(preview.conflicts, preview.warnings.slice(0, preview.warnings.length - preview.conflicts.length));
  if (!preview.token) return { status: "blocked", messages: preview.warnings.length > 0 ? preview.warnings : ["Nothing was saved."] };
  return null;
}

/**
 * Clear the editor's draft after a good save, or keep the remainder when only some changes
 * saved. The apply is committed by now, so a draft that cannot be kept never fails the save:
 * the old draft stays.
 */
async function settleDraft(user: CurrentUser, draft: DraftRef, remainder: unknown): Promise<void> {
  if (remainder === undefined || remainder === null) {
    await discardDraft(user, draft);
    return;
  }
  try {
    await saveDraft(user, draft, remainder);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
  }
}

/** The result of an apply in words for the form. A good save clears the editor's draft, or keeps the remainder. */
async function finishApply(user: CurrentUser, result: ApplyResult, draft: DraftRef | undefined, remainder?: unknown): Promise<SaveResult> {
  if (result.ok) {
    if (draft) await settleDraft(user, draft, remainder);
    return { status: "saved", changesetId: result.changesetId };
  }
  if (result.reason === "blocked") return { status: "blocked", messages: result.messages };
  return conflictResult(result.conflicts.map((c) => ({ record: c.record, expectedRev: c.expectedRev, current: c.current, proposed: c.proposed })));
}

/**
 * The review step of an editor (architecture 5): the server's preview of the draft's edits, the
 * same preview that the apply then commits. Nothing is written but the stored preview.
 */
export async function previewAdminChanges(input: SaveInput, getUser: GetUser = requireAdmin): Promise<ReviewResult> {
  const made = await adminPreview(input, getUser);
  if (!("token" in made)) return made;
  return { status: "preview", token: made.token, changesetId: made.changesetId, readout: await previewReadout(made.preview.items, made.preview.notes) };
}

/** Apply the preview that the review step showed. */
export async function applyAdminPreview(input: { token: string; draft?: DraftRef; remainder?: unknown }, getUser: GetUser = requireAdmin): Promise<SaveResult> {
  const user = await getUser(["ADMIN"]);
  return finishApply(user, await applyChanges(user, input.token), input.draft, input.remainder);
}

/**
 * Save, and apply at once when the save stops at a review (a change that moves an address): for a
 * form whose own review already told what the change does (a show's delete, a switch of names).
 * `make` builds the input, so a refusal of the build is words for the form too. A refusal (an
 * invalid or missing record) is a `blocked` result, not an error page.
 */
export async function saveAndApply(make: () => Promise<SaveInput> | SaveInput, getUser?: GetUser): Promise<SaveResult> {
  try {
    const input = await make();
    const result = await saveAdminChanges(input, getUser);
    return result.status === "preview" ? await applyAdminPreview({ token: result.token, ...(input.draft ? { draft: input.draft } : {}) }, getUser) : result;
  } catch (err) {
    if (err instanceof AppError && (err.code === "invalid_input" || err.code === "not_found")) return { status: "blocked", messages: [err.message] };
    throw err;
  }
}

/**
 * Save the edits a compound builder makes, for a page that calls the same builder as the MCP
 * `preview_action` (a rendition made a variant, HSA-374; a promotion, HSA-376). A refusal of the
 * build is a `blocked` result with one message for each line of the builder's words.
 */
export async function saveBuiltEdits(build: () => Promise<unknown>, evidence: unknown, getUser?: GetUser): Promise<SaveResult> {
  try {
    return await saveAdminChanges({ edits: await build(), evidence }, getUser);
  } catch (err) {
    if (err instanceof AppError && (err.code === "invalid_input" || err.code === "not_found")) return { status: "blocked", messages: err.message.split("\n") };
    throw err;
  }
}

/** The admin applies an agent's open preview from its page, in place of the agent. */
export async function applyPendingPreview(changesetId: number, getUser: GetUser = requireAdmin): Promise<SaveResult> {
  const user = await getUser(["ADMIN"]);
  return finishApply(user, await applyPreviewById(user, changesetId), undefined);
}

export interface RecentEvidence {
  evidence: Evidence;
  /** The choice in words, for the button. */
  label: string;
  /** The source's title and the contributor's name, when the evidence names them: the cite form's "last used" (HSA-355). */
  names?: { source: string | null; contributor: string | null };
}

/** The most recent distinct evidence choices of a user, newest first. "Own knowledge" is not listed. */
export async function recentEvidence(userId: string, limit = 5): Promise<RecentEvidence[]> {
  const rows = await getPrisma().changeset.findMany({
    where: { userId, path: "ADMIN", status: "APPLIED", ownKnowledge: false },
    orderBy: { id: "desc" },
    take: 50,
    include: EVIDENCE_INCLUDE,
  });
  const seen = new Set<string>();
  const out: RecentEvidence[] = [];
  for (const row of rows) {
    const evidence: Evidence = {
      ...(row.sourceId !== null ? { sourceId: row.sourceId } : {}),
      ...(row.recordingId !== null ? { recordingId: row.recordingId } : {}),
      ...(row.contributorId !== null ? { contributorId: row.contributorId } : {}),
      ...(row.place ? { place: row.place } : {}),
    };
    const key = JSON.stringify(evidence);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ evidence, label: describeChangeEvidence(row), names: { source: row.source?.title ?? null, contributor: row.contributor?.name ?? null } });
    if (out.length === limit) break;
  }
  return out;
}
