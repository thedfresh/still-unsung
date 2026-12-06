import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import type { RawEdit } from "@/lib/data/compound/delete";
import { labelClashWords } from "@/lib/data/wording/passages";
import { rowFactsOf, rowLine } from "@/lib/data/labels/row-line";
import { labelClash, proposeLabels } from "@/lib/lyrics/labels";
import {
  planPromotion,
  promotionEdits,
  promotionProblems,
  unusedAfter,
  type NewVersionInput,
  type PromoteSource,
  type PromotionPlan,
  type RowChoice,
} from "@/lib/lyrics/promote";

/**
 * The relabel builder (HSA-370): the labels code proposes for a work's passages, from their roles
 * and the order of the version shown by default (`proposeLabels`), as one update per passage that
 * changes. The MCP `preview_action` tool (`relabel_passages`) previews them; the lyric page's draft
 * adds the same labels to its own save. Rows point at the passage, so they keep it under its new label.
 */
export async function relabelEdits(tx: Tx, workId: number): Promise<RawEdit[]> {
  const work = await tx.work.findUnique({
    where: { id: workId },
    select: {
      displayVersionId: true,
      passages: { orderBy: { id: "asc" }, select: { id: true, rev: true, label: true, role: true } },
      displayVersion: { select: { passages: { orderBy: { position: "asc" }, select: { passageId: true } } } },
    },
  });
  if (!work) throw new AppError("not_found", `Work ${workId} does not exist.`);
  if (!work.displayVersion) throw new AppError("invalid_input", `Work ${workId} has no version shown by default, so its passages have no order to label them by. Set the work's displayVersionId first.`);
  const relabels = proposeLabels(
    work.passages.map((passage) => ({ key: passage.id, label: passage.label, role: passage.role })),
    work.displayVersion.passages.map((place) => place.passageId),
  );
  if (relabels.length === 0) throw new AppError("invalid_input", `The passages of work ${workId} already have the labels their roles and order give. Nothing to change.`);
  const clash = labelClash(
    relabels,
    work.passages.map((passage) => ({ key: passage.id, label: relabels.find((r) => r.key === passage.id)?.to ?? passage.label })),
  );
  if (clash !== null) throw new AppError("invalid_input", labelClashWords(clash.to));
  const revOf = new Map(work.passages.map((passage) => [passage.id, passage.rev]));
  return relabels.map((relabel) => ({ op: "update", type: "Passage", id: relabel.key, rev: revOf.get(relabel.key), fields: { label: relabel.to } }));
}

/** The input of a promotion (HSA-375): the MCP `promote_variants` and the lyric page's promote flow send it. */
export interface PromoteInput {
  variantIds: number[];
  version: NewVersionInput;
  /** A passage's words in the new version, by passage ID: a choice between two variants, or an edit. */
  words?: Record<string, string>;
  /** What happens to each partial row, by segment ID. A row left out stays ("leave"). */
  choices?: Record<string, RowChoice>;
}

export interface Promotion {
  plan: PromotionPlan;
  edits: RawEdit[];
  /** The promoted variants that no row ticks after the save, with the choices made. */
  unused: number[];
  /** Each row's line ("1981-03-14 · Test Band · set 1, row 2"), by segment ID. */
  rowLines: Map<number, string>;
  /** Each passage's label, by ID. */
  passageLabels: Map<number, string>;
  /** Each variant's name, by ID. */
  variantNames: Map<number, string>;
  /** The old version. */
  version: { id: number; name: string };
}

function byKey<T>(record: Record<string, T> | undefined): Map<number, T> {
  return new Map(Object.entries(record ?? {}).map(([key, value]) => [Number(key), value]));
}

/** What the promotion reads of the old version and its rows, in a fixed number of queries. */
async function promoteSource(tx: Tx, variantIds: readonly number[]) {
  if (variantIds.length === 0) throw new AppError("invalid_input", "Name at least one variant to promote.");
  const named = await tx.variant.findMany({ where: { id: { in: [...variantIds] } }, select: { id: true, versionId: true } });
  const missing = variantIds.find((id) => !named.some((v) => v.id === id));
  if (missing !== undefined) throw new AppError("not_found", `Variant ${missing} does not exist.`);
  const versionIds = [...new Set(named.map((v) => v.versionId))];
  if (versionIds.length > 1) throw new AppError("invalid_input", `The variants belong to ${versionIds.length} versions (${versionIds.join(", ")}). Promote the variants of one version at a time.`);
  const version = await tx.version.findUniqueOrThrow({
    where: { id: versionIds[0] },
    select: {
      id: true,
      name: true,
      workId: true,
      versionOf: true,
      passages: { orderBy: { position: "asc" }, select: { passageId: true, wording: true, startsStanza: true } },
      variants: { orderBy: { id: "asc" }, select: { id: true, name: true, passages: { orderBy: { id: "asc" }, select: { passageId: true, change: true, wording: true } } } },
    },
  });
  if (version.versionOf !== "WORDS") throw new AppError("invalid_input", `Version ${version.id} is a tune version. Only the variants of a words version make a new words version.`);
  const segments = await tx.segment.findMany({
    where: { wordsVersionId: version.id, variants: { some: { variantId: { in: [...variantIds] } } } },
    select: { id: true, rev: true, variants: { orderBy: { id: "asc" }, select: { id: true, rev: true, variantId: true } } },
  });
  // The rows in show order, then by set and row.
  const facts = await rowFactsOf(tx, segments.map((s) => s.id));
  const order = new Map(facts.map((f, i) => [f.segmentId, i]));
  segments.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const passages = await tx.passage.findMany({ where: { workId: version.workId }, select: { id: true, label: true } });
  const source: PromoteSource = {
    workId: version.workId,
    versionId: version.id,
    places: version.passages,
    variants: version.variants,
    rows: segments.map((s) => ({ segmentId: s.id, rev: s.rev, ticks: s.variants })),
  };
  return {
    source,
    version: { id: version.id, name: version.name },
    rowLines: new Map(facts.map((f) => [f.segmentId, rowLine(f, "place")])),
    passageLabels: new Map(passages.map((p) => [p.id, p.label])),
    variantNames: new Map(version.variants.map((v) => [v.id, v.name])),
  };
}

/**
 * Promote variants into a new version (HSA-375): the plan of `planPromotion` and its edits, for
 * one changeset. Refused, with every reason: variants of more than one version; two variants that
 * give one passage different words with no choice in `words`; "move" without its renditions.
 * With no choice, every partial row stays on the old version.
 */
export async function promoteVariants(tx: Tx, input: PromoteInput): Promise<Promotion> {
  const variantIds = [...new Set(input.variantIds)];
  const read = await promoteSource(tx, variantIds);
  const words = byKey(input.words);
  const choices = byKey(input.choices);
  const plan = planPromotion(read.source, variantIds, words);
  const passage = (id: number) => read.passageLabels.get(id) ?? `passage ${id}`;
  const variant = (id: number) => read.variantNames.get(id) ?? `variant ${id}`;
  const row = (id: number) => read.rowLines.get(id) ?? `segment ${id}`;
  const problems = promotionProblems(read.source, plan, { variantIds, version: input.version, words, choices }, { passage, variant, row });
  if (problems.length > 0) throw new AppError("invalid_input", problems.join("\n"));
  const edits: RawEdit[] = promotionEdits(read.source, plan, input.version, choices).map((edit) => ({ ...edit }));
  return { plan, edits, unused: unusedAfter(plan, variantIds, choices), ...read };
}

/** The edits of a promotion, for the shared save: one changeset, one Undo. */
export async function promoteVariantsEdits(tx: Tx, input: PromoteInput): Promise<RawEdit[]> {
  return (await promoteVariants(tx, input)).edits;
}
