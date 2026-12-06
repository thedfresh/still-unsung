import type { Ctx } from "./context.ts";
import type { ReviewedAction } from "./name-fixes.ts";
import { IMPORT_ACTOR_EMAIL as ACTOR_EMAIL } from "../../src/lib/changes/import-actor.ts";

// HSA-329: the last import step. It applies the reviewed list's REVIEWED_ACTIONS in order, through
// the compound-action builders and the shared save (CONVENTIONS, catalogue: "Compound actions" and
// "The shared save"). It has no write code of its own. The save modules use the "@/" alias, so
// they load on first use (run.ts registers the alias for Node first).

const EVIDENCE = { ownKnowledge: true };

type Edits = Array<Record<string, unknown>>;

/** The save, the builder and the admin actor, loaded on first use. */
async function loadSave(ctx: Ctx) {
  // The save reads the app's shared client: point it at the import's own client, even if another is set.
  const shared = globalThis as unknown as { prisma?: unknown };
  shared.prisma = ctx.db;
  const { getPrisma } = await import("../../src/lib/db.ts");
  if (getPrisma() !== ctx.db) throw new Error("The shared save does not use the import's database client.");
  const { saveAdminChanges, applyAdminPreview } = await import("../../src/lib/data/changes/admin-save.ts");
  const { buildActionEdits } = await import("../../src/lib/data/compound/actions.ts");
  const user = await ctx.db.user.create({ data: { name: "Legacy import", email: ACTOR_EMAIL, role: "ADMIN" } });
  const actor = { id: user.id, email: ACTOR_EMAIL, name: user.name, role: "ADMIN" as const, via: "session" as const };
  const getUser = async () => actor;
  /** One save. A refusal, a conflict or a block stops the run. Returns the changeset's ID. */
  async function save(edits: Edits): Promise<number> {
    let result = await saveAdminChanges({ edits, evidence: EVIDENCE }, getUser);
    // A change of an address comes back as a preview: apply it as it stands.
    if (result.status === "preview") result = await applyAdminPreview({ token: result.token }, getUser);
    if (result.status === "saved") return result.changesetId;
    throw new Error(result.status === "preview" ? "the save asked for a second review" : result.messages.join(" "));
  }
  return { save, buildActionEdits };
}

export async function applyReviewedActions(ctx: Ctx): Promise<void> {
  const actions = [...ctx.settings.nameFixes.reviewedActions];
  if (actions.length === 0) return;
  const { save, buildActionEdits } = await loadSave(ctx);
  ctx.line("Reviewed actions", `Applied as the admin user ${ACTOR_EMAIL}, through the shared save.`);

  async function mergeShow(action: Extract<ReviewedAction, { kind: "merge-show" }>): Promise<string | undefined> {
    const loserId = ctx.showByEvent.get(action.loser);
    const survivorId = ctx.showByEvent.get(action.survivor);
    if (loserId === undefined || survivorId === undefined) return undefined;
    // First all the loser's sets go, each with its parts, in one save: a save rule refuses a show
    // with a lone "Set 2". Then the show merges into the survivor.
    const sets = await ctx.db.set.findMany({ where: { showId: loserId }, orderBy: { id: "asc" }, select: { id: true } });
    const segments = await ctx.db.segment.findMany({ where: { set: { showId: loserId } }, select: { id: true } });
    const changesets: number[] = [];
    if (sets.length > 0) {
      const edits: Edits = [];
      for (const set of sets) edits.push(...(await buildActionEdits({ action: "delete_with_parts", type: "Set", id: set.id })));
      changesets.push(await save(edits));
    }
    // A delete with `mergeInto` is expanded by the save's preview into the whole merge.
    changesets.push(await save([{ op: "delete", type: "Show", id: loserId, mergeInto: survivorId }]));
    ctx.showByEvent.delete(action.loser);
    // The loser's segments are gone: a later entry that names one stays unused and the report lists it.
    const gone = new Set(segments.map((segment) => segment.id));
    for (const [performance, segmentId] of ctx.segmentByPerformance) if (gone.has(segmentId)) ctx.segmentByPerformance.delete(performance);
    return `events:${action.loser} merged into events:${action.survivor} (${sets.length} sets deleted first; changesets ${changesets.join(", ")})`;
  }

  async function moveSegment(action: Extract<ReviewedAction, { kind: "move-segment" }>): Promise<string | undefined> {
    const segmentId = ctx.segmentByPerformance.get(action.performance);
    if (segmentId === undefined) return undefined;
    const placed = (performance: number | undefined) => (performance === undefined ? undefined : ctx.segmentByPerformance.get(performance));
    const before = placed(action.before);
    const after = placed(action.after);
    if ((action.before !== undefined && before === undefined) || (action.after !== undefined && after === undefined)) return undefined;
    const { setId } = await ctx.db.segment.findUniqueOrThrow({ where: { id: segmentId }, select: { setId: true } });
    const edits: Edits = await buildActionEdits({
      action: "move_segments",
      segmentIds: [segmentId],
      setId,
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
    });
    if (action.privateNote !== undefined) {
      edits.push(
        { op: "create", type: "Note", ref: "note", fields: { body: action.privateNote, isPublic: false } },
        { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "note" }, entityId: segmentId } },
      );
    }
    if (edits.length === 0) return `performances:${action.performance} was already in place`;
    const changesetId = await save(edits);
    return `performances:${action.performance} moved${action.privateNote === undefined ? "" : ", private note added"} (changeset ${changesetId})`;
  }

  for (const [index, action] of actions) {
    // Every failure of an action, from its edits or its save, names the action.
    let result: string | undefined;
    try {
      result = action.kind === "merge-show" ? await mergeShow(action) : await moveSegment(action);
    } catch (err) {
      throw new Error(`REVIEWED_ACTIONS ${index} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    // An entry names an old record the import does not have: it stays unused and the report lists it.
    if (result === undefined) continue;
    ctx.useFix("REVIEWED_ACTIONS", index);
    ctx.line("Reviewed actions", `${index}. ${action.kind}: ${result}`);
  }
}
