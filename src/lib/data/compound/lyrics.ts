import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import type { RawEdit } from "@/lib/data/compound/delete";
import { labelClashWords } from "@/lib/data/wording/passages";
import { labelClash, proposeLabels } from "@/lib/lyrics/labels";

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
